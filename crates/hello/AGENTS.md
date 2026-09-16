# Hello crate

- Keep reusable behavior in `src/lib.rs` and the CLI wrapper in `src/main.rs`.
- Preserve the workspace Rust edition and toolchain settings.
- Build with `pnpm --filter @crates/hello build`.
- Check formatting and Clippy with `pnpm --filter @crates/hello check`.
- Test with `pnpm --filter @crates/hello test`.
- Type-check with `pnpm --filter @crates/hello typecheck`.
