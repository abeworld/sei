# Buddy V1 implementation handoff

Base: e0d0277509ada6c66b522cab15b1c7b271d41a8c (Sei 0.6.12).
Branch: buddy/v1-integrated. Owner specification: buddy-v1.md, 13 November 2026.
One integrated candidate; internal checkpoints do not require approval.

## Runtime and isolation

Local Node 22.23.5 runtime downloaded with SHA256 verification under C:/Temp/buddy-v1-runtime.
No global Node replacement. npm ci --ignore-scripts bootstraps offline tests, followed by selected Electron/esbuild install hooks and Live2D core fetch. Native game rendering is outside this read-only companion experiment.
Launcher sets SEI_BUDDY_V1=1, SEI_DEV_USERDATA=Buddy V1. Electron development identity resolves userData under appData/Buddy V1. Updater skips non-packaged builds. Analytics disabled for experimental launch. Computer-control tools disabled in Buddy mode. Credentials never copied; normal sign-in is required.

## Ownership and continuation

Shared contracts: src/shared/buddyPolicy.ts and ipc.ts. Backend: src/main/backseat/buddyService.ts integrated into backseatService.ts. UI: BuddyControls plus voice and capture stores. Storage: knowledgeStore.ts snapshot transaction and restore.
No automated live model runs authorized without explicit cap. Preserve existing voice by supported character import/cloud roster; do not clone live profile or tokens.

See PLAYTEST.md and VERIFICATION.md for final results, limitations, and acceptance mapping.
