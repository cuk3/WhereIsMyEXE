# WhereIsMyEXE

**English** · [Русский](README.ru.md)

[![Latest release](https://img.shields.io/github/v/release/cuk3/WhereIsMyEXE)](https://github.com/cuk3/WhereIsMyEXE/releases/latest) [![CI](https://github.com/cuk3/WhereIsMyEXE/actions/workflows/ci.yml/badge.svg)](https://github.com/cuk3/WhereIsMyEXE/actions/workflows/ci.yml) [![MIT license](https://img.shields.io/badge/license-MIT-blue)](LICENSE)

Turn a GitHub release file list into download buttons in your README. An optional GitHub Action keeps the selected links, sizes and version up to date.

[Open the builder](https://cuk3.github.io/WhereIsMyEXE/) · [See the demo README](https://github.com/cuk3/WhereIsMyEXE-demo#readme) · [Download standalone HTML](https://github.com/cuk3/WhereIsMyEXE/releases/latest)

![Before and after. A GitHub release file list becomes platform download buttons in the README.](examples/banner.svg)

## Installation

1. Paste a public GitHub URL or `owner/repo` into the builder and choose **Find release**. Try `cuk3/WhereIsMyEXE-demo` for text-only ZIPs from five platforms.
2. Under **Platforms**, choose the files to show. **Files and rules** lists CLI builds separately and leaves them unchecked. Select them explicitly if needed, and keep one file per platform, CPU and format combination. Pick a style and update mode, then review the light and dark previews.
3. Click **Download ZIP** and extract it. Copy `whereismyexe/` into the project root. **The Markdown needs the local SVG files in that folder.** If the kit contains a hidden `.github/` folder, copy its files into the matching locations under your existing `.github/`. Check for conflicts before replacing files.
4. Paste the contents of `buttons.md` into the root `README.md`. Keep both marker comments on their own lines outside code fences. To reinstall, replace the existing marked block, including its comments. Commit the README and assets, then check the rendered README and click a download button.
5. For automatic updates, commit the generated config and workflow to the default branch. Run **Actions → WhereIsMyEXE → Run workflow** on that branch. Leave **Preview without changing files** checked to inspect the proposed paths, then run again with it unchecked to apply the update.

<details>
<summary>Watch a short builder demo</summary>

![The demo repository is loaded in the builder and its download buttons are previewed.](examples/demo.gif)

</details>

## Button styles

![Six download button styles: Native, Fluent, Minimal, Retro, Terminal and Custom.](examples/styles.svg)

## Supported downloads

| Platform | Architecture labels | Release files |
| --- | --- | --- |
| Windows | x64, ARM64, x86 | EXE, MSI, MSIX, ZIP |
| macOS | Apple Silicon, Intel, Universal | DMG, PKG, ZIP, tar archives |
| Linux | x64, ARM64, x86, ARMv7, RISC-V 64 | AppImage, DEB, RPM, Flatpak, Flatpakref, pkg.tar.zst, ZIP, tar archives |
| Android | ARM64, ARMv7, x64, x86, Universal | APK, ZIP |
| iOS | ARM64 | IPA, ZIP |

The builder reads release metadata and uses filenames to identify platforms, formats and CPUs. It recognizes aliases such as `amd64`, `x86_64`, `aarch64` and `arm64-v8a`. Shared archives need a platform hint or your explicit choice. Supported tar suffixes include `.tar.gz`, `.tgz`, `.tar.xz`, `.tar.bz2` and `.tar.zst`. When a CPU is missing, the button shows the platform alone. You can fill in missing details under **Files and rules**. A download link to a package such as an IPA does not install it or check device compatibility.

## Update modes

| Update mode | Required permissions | What happens after a release |
| --- | --- | --- |
| Commit | `contents: write` | One commit updates the default branch. |
| Pull request | `contents: write` and `pull-requests: write` | Review one PR from `whereismyexe/update` and merge it yourself. |
| Static | None | Keep the SVGs and Markdown. Export again for the next release. |

A check-only invocation can use `contents: read`. The generated workflow also supports applying changes and requests the corresponding write permissions. The action uses the built-in `GITHUB_TOKEN` to read metadata and Git objects, publish an atomic commit and optionally open a PR. The site never asks for a token. The action does not check out or execute your project.

### Protected branches

Use PR mode. Check [Actions permissions](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/enabling-features-for-your-repository/managing-github-actions-settings-for-a-repository) if the bot cannot create PRs. Follow your project’s review and status check rules. If a human edits the update branch or the base advances during review, inspect the changes, preserve any work, then close the stale PR and remove its dedicated branch before retrying. Check the latest successful run before merging. An earlier PR can be stale after a failed run.

### Publishing from CI

When another workflow publishes with `GITHUB_TOKEN`, GitHub [limits downstream triggers](https://docs.github.com/en/actions/how-tos/write-workflows/choose-when-workflows-run/trigger-a-workflow). Copy the **pinned step** from the generated `INSTALL.md` to your trusted release job after all uploads. Match the mode, permissions and `concurrency.group: whereismyexe-update` of the installed workflow. Do not run that job on untrusted pull requests. A manually dispatched publisher must run on the default branch.

## How matching works

The action reconciles GitHub’s current stable **Latest** release. It compares exact filenames with `{tag}`, `{version}` (leading v removed before a digit) and optional `{arch}` tokens. A rule like `Sample-{version}-windows-x64.zip` matches `Sample-1.2.1-windows-x64.zip` for `v1.2.1`. Fixed filenames work too. See the [schema](schema/config.schema.json) and [example](examples/whereismyexe.json).

If a required file is still uploading, the action retries after 15, 45 and 120 seconds. Missing or ambiguous files stop the update for **all selected** buttons. The previous links remain in the README. A deleted asset can still break an old link. Finish the upload and rerun with preview off. A new build stays hidden until you select it in a fresh kit. Regenerate the kit after renaming assets.

The workflow listens for published and released events, skips prereleases and checks daily at 05:37 UTC. Remove `schedule` to turn off the daily check. [Scheduled runs](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#schedule) can be delayed or disabled after inactivity. An explicit tag URL and manual links produce a static kit. Switch to Latest to enable updates.

## Scope and maintenance

- Public github.com projects, a root UTF-8 `README.md` and up to 32 selected buttons. Each platform, CPU and format combination gets one file. **All downloads** links to the full release. Check the files yourself before sharing them.
- Config version 2 stores each platform explicitly and uses stable IDs such as `linux-x64-deb`. Version 1 Windows configurations and SVG paths still work.
- The builder runs in your browser. The built-in examples use saved LocalSend and PowerToys metadata. Live import calls the public GitHub API and can hit [rate limits](https://docs.github.com/en/rest/using-the-rest-api/rate-limits-for-the-rest-api). No analytics, hosted badge service or executable downloads are needed. Your custom PNG becomes public inside the SVG.
- **Upgrade** by reviewing a fresh kit and the pinned Action SHA. Replace the existing block and managed files, including the step in any separate release workflow. Never add duplicate markers.
- **Pause** by disabling the workflow and removing any extra publishing step. Existing buttons keep working while their assets are available. For full removal, delete the marked block, generated SVGs, `.github/whereismyexe.json`, `.github/whereismyexe-icon.png` if present and `.github/workflows/whereismyexe.yml`. Keep unrelated files. Review any open PR. For a bad update, pause and revert just its commit.
- [Build, tests and troubleshooting](docs/development.md) · [Contributing](CONTRIBUTING.md)

## License

Copyright © 2026 [cuk3](https://github.com/cuk3). WhereIsMyEXE is available under the [MIT License](LICENSE), including the original v1.0.0 release. You can use, modify and distribute the software for free or commercially. Keep the copyright and license notices in copies or substantial portions of the software.

Credit next to your download buttons is optional. To add it, paste this line **after** the closing WhereIsMyEXE comment so automatic updates preserve it.

```markdown
Made with [WhereIsMyEXE](https://github.com/cuk3/WhereIsMyEXE) by [cuk3](https://github.com/cuk3).
```

Third-party names and marks belong to their owners. This project is independent of GitHub and the projects used as examples.
