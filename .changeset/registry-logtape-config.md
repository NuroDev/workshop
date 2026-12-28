---
'@nurodev/synology-registry': minor
---

Stop configuring LogTape on import, which replaced the logging config of the Worker. The registry now logs nothing until the Worker configures LogTape for the `synology-registry` category, as the README shows.
