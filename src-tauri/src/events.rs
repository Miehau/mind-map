use crate::cli::{MessageChunkEvent, MessageErrorEvent};
use crate::storage::Storage;
use tauri::{Emitter, Manager};

/// Sets up event listeners for message streaming
pub fn setup_message_listeners(app: &tauri::App) {
    let app_handle = app.handle().clone();

    // Listen for message_chunk events to update message content in storage
    app_handle.listen("message_chunk", move |event| {
        if let Ok(chunk_event) = serde_json::from_str::<MessageChunkEvent>(&event.payload()) {
            if chunk_event.is_complete {
                // Message is complete, we can finalize it if needed
                tracing::info!("Message {} completed", chunk_event.message_id);
            } else {
                // Accumulate chunks - the CLI manager already handles this
                tracing::debug!(
                    "Message {} chunk: {}",
                    chunk_event.message_id,
                    chunk_event.chunk
                );
            }
        }
    });

    // Listen for message_error events
    let app_handle2 = app.handle().clone();
    app_handle2.listen("message_error", move |event| {
        if let Ok(error_event) = serde_json::from_str::<MessageErrorEvent>(&event.payload()) {
            tracing::error!(
                "Message {} error: {}",
                error_event.message_id,
                error_event.error
            );
        }
    });
}
