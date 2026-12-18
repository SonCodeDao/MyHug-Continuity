# ADR 0001: Local runtime and deterministic SQLite retrieval

Status: accepted for milestone one.

Node.js 26 is available on this Windows system and its built-in SQLite exposes FTS5. Rust and Cargo are unavailable. Use ECMAScript modules and Node's SQLite for the first vertical slice. It minimizes native build prerequisites, retains SQLite portability, and permits deterministic retrieval without API keys.

The SQLite API is a release candidate. Isolate storage queries behind a store API; test every supported runtime before expanding compatibility. Use strict schema migrations, prepared statements, atomic writes and explicit project scopes. Retain Rust as a future evaluation, especially for a standalone binary and Tauri desktop integration.

Use explicit human confirmation for constraints; imported and agent-submitted data stay unverified. Context uses structured data and a UTF-8 byte budget, which does not claim to be a model token count.
