# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

This is a Tauri v2 desktop application with a React + TypeScript frontend. The project uses Bun as the package manager and Vite for bundling the frontend.

## Commands

### Development
- `bun run dev` - Start Vite development server (frontend only, runs on port 1420)
- `bun run tauri dev` - Run the Tauri app in development mode (starts Vite dev server + native app)

### Building
- `bun run build` - Build the frontend (TypeScript compilation + Vite build)
- `bun run tauri build` - Build the complete Tauri application bundle

### Preview
- `bun run preview` - Preview the Vite production build

## Version Control

**IMPORTANT**: This project uses **jj (jujutsu)** for version control.

- Commit changes after completing each feature
- Use jj commands (not git) for all version control operations
- Follow commit format from global CLAUDE.md: `[TICKET-ID] type: description`

## Architecture

### Frontend (src/)
- Built with React 19.1 and TypeScript
- Entry point: `src/main.tsx`
- Main component: `src/App.tsx`
- Uses Tauri API for frontend-backend communication via `invoke()`

### Backend (src-tauri/)
- Written in Rust using Tauri 2
- Entry point: `src-tauri/src/main.rs`
- Application logic: `src-tauri/src/lib.rs`
- Commands defined with `#[tauri::command]` macro are callable from frontend

### Communication Pattern
Frontend calls Rust backend using `invoke("command_name", { args })` from `@tauri-apps/api/core`. Backend commands are registered in `lib.rs` via `.invoke_handler(tauri::generate_handler![...])`.

## Configuration
- `tauri.conf.json` - Tauri configuration (window settings, build commands, app metadata)
- `vite.config.ts` - Vite configured for Tauri (fixed port 1420, HMR on 1421)
- `Cargo.toml` - Rust dependencies and build configuration

## State Management

### AppContext (src/context/AppContext.tsx)
Centralized state management via React Context providing:
- **Chat state**: `messages`, `isGenerating`, `currentSession`, `currentBranch`
- **Session management**: `sessions`, `createSession()`, `deleteSession()`
- **Message operations**: `sendMessage()`, `stopGeneration()`
- **Real-time streaming**: Event listeners for message chunks, errors, and CLI events

### API Layer (src/api.ts)
Tauri backend interface:
- `sendMessage()` - Invokes Tauri command to send chat messages
- `stopGeneration()` - Cancels ongoing AI generation
- Event listeners for streaming: `onMessageChunk`, `onMessageError`, `onCLIError`

## Component Structure

### Layout (src/components/Layout.tsx)
Three-panel resizable layout:
- **Left panel**: Session management (SessionList)
- **Center panel**: File editor and conversation tree visualization
- **Right panel**: Chat interface (ChatMessages + ChatInput)

### Chat Components

**ChatInput (src/components/ChatInput.tsx)**
- Message input with textarea
- Keyboard shortcuts: Enter to send, Shift+Enter for newline, ⌘Enter alternative
- Send/Stop button based on generation state
- Disabled when no session or AI is generating

**ChatMessages (src/components/ChatMessages.tsx)**
- Scrollable message list with auto-scroll to bottom
- Loading spinner during AI generation
- Empty state for new conversations

**MessageItem (src/components/MessageItem.tsx)**
- Individual message display (user/assistant styling)
- Copy button and branch creation for assistant messages
- File reference display
- Error state handling

### Other Components
- **SessionList** - Session CRUD operations
- **ConversationTree** - Branch visualization
- **Editor** - File editing interface
- **FileList** - File management UI

## Key Features

- **Real-time streaming**: AI responses stream character-by-character via Tauri events
- **Session-based**: Messages organized in sessions and branches
- **Conversation branching**: Create alternative conversation paths from any assistant message
- **Generation control**: Stop button to cancel ongoing AI responses
- **File tracking**: Messages can reference specific files
- **Keyboard shortcuts**: Enter/⌘Enter for sending messages
