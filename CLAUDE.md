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
