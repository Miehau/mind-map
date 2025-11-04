use anyhow::Result;
use notify::{RecommendedWatcher, RecursiveMode, Watcher};
use notify_debouncer_full::{new_debouncer, DebounceEventResult, Debouncer, FileIdMap};
use std::path::PathBuf;
use std::time::Duration;
use tauri::{AppHandle, Emitter};

#[derive(Clone, serde::Serialize)]
pub struct FileChangeEvent {
    pub path: String,
    pub kind: String, // "created", "modified", "deleted"
}

pub struct FileWatcher {
    _debouncer: Debouncer<RecommendedWatcher, FileIdMap>,
}

impl FileWatcher {
    pub fn new(app_handle: AppHandle, workspace_path: PathBuf) -> Result<Self> {
        let workspace_path_clone = workspace_path.clone();

        let debouncer = new_debouncer(
            Duration::from_millis(100),
            None,
            move |result: DebounceEventResult| {
                match result {
                    Ok(events) => {
                        for event in events {
                            if let Some(event_kind) = Self::classify_event(&event.kind) {
                                for path in &event.paths {
                                    // Only emit events for files within the workspace
                                    if path.starts_with(&workspace_path_clone) {
                                        let relative_path = path
                                            .strip_prefix(&workspace_path_clone)
                                            .unwrap_or(path)
                                            .to_string_lossy()
                                            .to_string();

                                        let file_event = FileChangeEvent {
                                            path: relative_path.clone(),
                                            kind: event_kind.clone(),
                                        };

                                        println!("[Watcher] File change detected: {:?} - {}", file_event.kind, file_event.path);

                                        // Emit file_tool_call event for compatibility
                                        match app_handle.emit("file_tool_call", &file_event) {
                                            Ok(_) => println!("[Watcher] ✓ Emitted file_tool_call event: {} - {}", file_event.kind, file_event.path),
                                            Err(e) => eprintln!("[Watcher] ✗ Failed to emit file_tool_call event: {}", e),
                                        }

                                        // Also emit specific event types
                                        let event_name = format!("file_{}", event_kind);
                                        match app_handle.emit(&event_name, &file_event) {
                                            Ok(_) => println!("[Watcher] ✓ Emitted {} event", event_name),
                                            Err(e) => eprintln!("[Watcher] ✗ Failed to emit {} event: {}", event_name, e),
                                        }
                                    }
                                }
                            }
                        }
                    }
                    Err(errors) => {
                        eprintln!("File watcher errors: {:?}", errors);
                    }
                }
            },
        )?;

        let mut watcher = FileWatcher {
            _debouncer: debouncer,
        };

        // Start watching the workspace directory
        watcher._debouncer
            .watcher()
            .watch(&workspace_path, RecursiveMode::Recursive)?;

        println!("File watcher started for: {}", workspace_path.display());

        Ok(watcher)
    }

    fn classify_event(kind: &notify::EventKind) -> Option<String> {
        use notify::EventKind;

        match kind {
            EventKind::Create(_) => Some("created".to_string()),
            EventKind::Modify(_) => Some("modified".to_string()),
            EventKind::Remove(_) => Some("deleted".to_string()),
            _ => None,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_classify_event() {
        use notify::{event::CreateKind, EventKind};

        assert_eq!(
            FileWatcher::classify_event(&EventKind::Create(CreateKind::File)),
            Some("created".to_string())
        );

        assert_eq!(
            FileWatcher::classify_event(&EventKind::Modify(notify::event::ModifyKind::Data(
                notify::event::DataChange::Any
            ))),
            Some("modified".to_string())
        );

        assert_eq!(
            FileWatcher::classify_event(&EventKind::Remove(notify::event::RemoveKind::File)),
            Some("deleted".to_string())
        );
    }
}
