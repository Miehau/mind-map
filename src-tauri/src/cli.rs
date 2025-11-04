use anyhow::{Context, Result};
use serde::{Deserialize, Serialize};
use std::sync::Arc;
use tauri::Emitter;
use tokio::io::{AsyncBufReadExt, AsyncWriteExt, BufReader};
use tokio::process::{Child, Command};
use tokio::sync::Mutex;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MessageChunkEvent {
    pub message_id: String,
    pub chunk: String,
    pub is_complete: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MessageErrorEvent {
    pub message_id: String,
    pub error: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CliErrorEvent {
    pub error: String,
    pub is_fatal: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FileToolCallEvent {
    pub message_id: String,
    pub file_id: String,
    pub operation: String,
}

pub struct CliManager {
    process: Arc<Mutex<Option<Child>>>,
    app_handle: tauri::AppHandle,
}

impl CliManager {
    pub fn new(app_handle: tauri::AppHandle) -> Self {
        Self {
            process: Arc::new(Mutex::new(None)),
            app_handle,
        }
    }

    pub async fn stop(&self) -> Result<()> {
        let mut process_guard = self.process.lock().await;
        if let Some(mut child) = process_guard.take() {
            child.kill().await.context("Failed to kill CLI process")?;
        }
        Ok(())
    }

    pub async fn is_running(&self) -> bool {
        self.process.lock().await.is_some()
    }

    pub async fn send_message(
        &self,
        message_id: String,
        conversation_history: String,
        working_dir: Option<String>,
    ) -> Result<()> {
        // Stop any existing process
        self.stop().await?;

        let app_handle = self.app_handle.clone();
        let process_arc = self.process.clone();

        // Spawn the CLI process
        tokio::spawn(async move {
            if let Err(e) = Self::run_cli_process(
                app_handle.clone(),
                process_arc,
                message_id.clone(),
                conversation_history,
                working_dir,
            )
            .await
            {
                let error_event = CliErrorEvent {
                    error: format!("CLI error: {}", e),
                    is_fatal: true,
                };
                let _ = app_handle.emit("cli_error", error_event);

                let message_error_event = MessageErrorEvent {
                    message_id,
                    error: format!("CLI error: {}", e),
                };
                let _ = app_handle.emit("message_error", message_error_event);
            }
        });

        Ok(())
    }

    async fn run_cli_process(
        app_handle: tauri::AppHandle,
        process_arc: Arc<Mutex<Option<Child>>>,
        message_id: String,
        conversation_history: String,
        working_dir: Option<String>,
    ) -> Result<()> {
        println!("[CLI] Starting CLI process for message: {}", message_id);
        println!("[CLI] Conversation history length: {} chars", conversation_history.len());
        println!("[CLI] Working dir: {:?}", working_dir);

        // Build command
        let mut cmd = Command::new("claude");
        cmd.arg("--permission-mode")
            .arg("acceptEdits")
            .stdin(std::process::Stdio::piped())
            .stdout(std::process::Stdio::piped())
            .stderr(std::process::Stdio::piped());

        // Set working directory if provided
        if let Some(dir) = &working_dir {
            println!("[CLI] Setting working directory to: {}", dir);
            cmd.current_dir(dir);
        }

        // Spawn process
        println!("[CLI] Spawning 'claude' process...");
        let mut child = match cmd.spawn() {
            Ok(child) => {
                println!("[CLI] ✓ Process spawned successfully");
                child
            }
            Err(e) => {
                eprintln!("[CLI] ✗ Failed to spawn 'claude': {}", e);

                // Emit error event to frontend
                let error_event = CliErrorEvent {
                    error: format!("Failed to spawn Claude CLI: {}. Is Claude Code installed and 'claude' in PATH?", e),
                    is_fatal: true,
                };
                let _ = app_handle.emit("cli_error", error_event);

                let msg_error = MessageErrorEvent {
                    message_id: message_id.clone(),
                    error: format!("Claude CLI not found. Please ensure Claude Code is installed and 'claude' is available in your PATH."),
                };
                let _ = app_handle.emit("message_error", msg_error);

                return Err(anyhow::anyhow!("Failed to spawn 'claude': {}", e));
            }
        };

        let stdin = child.stdin.take().context("Failed to get stdin")?;
        let stdout = child.stdout.take().context("Failed to get stdout")?;
        let stderr = child.stderr.take().context("Failed to get stderr")?;

        println!("[CLI] Got stdin, stdout, stderr handles");

        // Store the process
        {
            let mut process_guard = process_arc.lock().await;
            *process_guard = Some(child);
        }

        // Write conversation history to stdin
        println!("[CLI] Writing conversation history to stdin...");
        let mut stdin = stdin;
        stdin
            .write_all(conversation_history.as_bytes())
            .await
            .context("Failed to write to CLI stdin")?;
        stdin
            .write_all(b"\n")
            .await
            .context("Failed to write newline to CLI stdin")?;
        stdin.flush().await.context("Failed to flush stdin")?;
        drop(stdin); // Close stdin
        println!("[CLI] ✓ Conversation history written to stdin");

        // Read stdout in a separate task
        let app_handle_stdout = app_handle.clone();
        let message_id_stdout = message_id.clone();
        let stdout_task = tokio::spawn(async move {
            println!("[CLI] Starting stdout reader task...");
            let reader = BufReader::new(stdout);
            let mut lines = reader.lines();
            let mut accumulated_content = String::new();
            let mut line_count = 0;

            while let Ok(Some(line)) = lines.next_line().await {
                line_count += 1;
                println!("[CLI] Received line {}: {}", line_count, line);
                accumulated_content.push_str(&line);
                accumulated_content.push('\n');
            }

            println!("[CLI] ✓ Stdout reader finished, total lines: {}", line_count);
            println!("[CLI] Total accumulated content length: {}", accumulated_content.len());

            // Only emit once at the end with complete content
            let final_event = MessageChunkEvent {
                message_id: message_id_stdout.clone(),
                chunk: accumulated_content,
                is_complete: true,
            };
            println!("[CLI] Emitting single complete message_chunk event");
            let _ = app_handle_stdout.emit("message_chunk", final_event);
        });

        // Read stderr in a separate task
        let app_handle_stderr = app_handle.clone();
        let message_id_stderr = message_id.clone();
        let stderr_task = tokio::spawn(async move {
            println!("[CLI] Starting stderr reader task...");
            let reader = BufReader::new(stderr);
            let mut lines = reader.lines();

            while let Ok(Some(line)) = lines.next_line().await {
                eprintln!("[CLI] STDERR: {}", line);

                // Check if it's a fatal error
                let is_fatal = line.contains("error") || line.contains("fatal");

                let error_event = CliErrorEvent {
                    error: line.clone(),
                    is_fatal,
                };
                let _ = app_handle_stderr.emit("cli_error", error_event);

                if is_fatal {
                    let message_error = MessageErrorEvent {
                        message_id: message_id_stderr.clone(),
                        error: line,
                    };
                    let _ = app_handle_stderr.emit("message_error", message_error);
                }
            }
        });

        // Wait for both tasks to complete
        println!("[CLI] Waiting for stdout and stderr tasks to complete...");
        let _ = tokio::join!(stdout_task, stderr_task);

        // Wait for process to exit
        {
            let mut process_guard = process_arc.lock().await;
            if let Some(mut child) = process_guard.take() {
                println!("[CLI] Waiting for child process to exit...");
                let _ = child.wait().await;
            }
        }

        println!("[CLI] ✓ CLI process completed");

        Ok(())
    }
}
