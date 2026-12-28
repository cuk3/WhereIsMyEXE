# WhereIsMyEXE

**English** · [Русский](README.ru.md)

**Put Windows download buttons in your GitHub README and keep them up to date.** Visitors pick x64 or ARM64 and download the file directly from GitHub Releases.

[Open the builder](https://cuk3.github.io/WhereIsMyEXE/) · [Live demo](https://github.com/cuk3/WhereIsMyEXE-demo#readme) · [Release](https://github.com/cuk3/WhereIsMyEXE/releases/latest)

![Examples of six download button styles](examples/styles.svg)

## Installation

1. Paste a public `owner/repo` or GitHub URL into the [builder](https://cuk3.github.io/WhereIsMyEXE/) and choose **Find release**. Try `cuk3/WhereIsMyEXE-demo` for two harmless ZIPs containing text.
2. Check the files. If GitHub has several installers, select the distribution, architecture and scope you ship. The builder reads metadata only. Check ambiguous archives yourself.
3. Choose Native, Fluent, Minimal, Retro, Terminal or Custom. Review both themes and choose how to publish updates.
4. **Download ZIP**. Copy `whereismyexe/` and any files inside the hidden `.github/` folder into the project root. Keep paths and review name collisions. Paste **the contents** of `buttons.md` into the root `README.md` once. Preserve both comment lines and keep them outside code fences. `INSTALL.md` and `buttons.md` can stay on your machine.
5. Commit to your default branch before the next release. Open **Actions → WhereIsMyEXE → Run workflow** on that branch. Keep preview checked to inspect the proposed changes. Uncheck it to apply them.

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

If a required file is still uploading, the action retries after 15, 45 and 120 seconds. Missing or ambiguous files stop the update for **both** buttons. The previous links remain in the README. A deleted asset can still break an old link. Finish the upload and rerun with preview off. Use the builder again for a renamed product or a new architecture.

The workflow listens for published and released events, skips prereleases and checks daily at 05:37 UTC. Remove `schedule` to turn off the daily check. [Scheduled runs](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#schedule) can be delayed or disabled after inactivity. An explicit tag URL and manual links produce a static kit. Switch to Latest to enable updates.

## Scope and maintenance

- The builder runs in a modern browser on Windows, macOS or Linux. The buttons currently target Windows downloads only. **All downloads** links to the full release, including other platforms.
- Public github.com projects, a root UTF-8 `README.md`, one Windows product, EXE, MSI or Windows ZIP and up to two architectures. A filename or size cannot establish a download’s safety.
- The builder runs in your browser. The demo uses frozen PowerToys metadata. Live import calls the public GitHub API and can hit [rate limits](https://docs.github.com/en/rest/using-the-rest-api/rate-limits-for-the-rest-api). No analytics, hosted badge service or executable downloads are needed. Your custom PNG becomes public inside the SVG.
- **Upgrade** by reviewing a fresh kit and the pinned Action SHA. Replace the existing block and managed files, including the step in any separate release workflow. Never add duplicate markers.
- **Pause** by disabling the workflow and removing any extra publishing step. Existing buttons keep working while their assets are available. For full removal, delete the marked block, generated SVGs, `.github/whereismyexe.json`, `.github/whereismyexe-icon.png` if present and `.github/workflows/whereismyexe.yml`. Keep unrelated files. Review any open PR. For a bad update, pause and revert just its commit.
- [Build, tests and troubleshooting](docs/development.md)

## License

Copyright © 2026 [cuk3](https://github.com/cuk3). WhereIsMyEXE is available under the [MIT License](LICENSE), including the original v1.0.0 release. You can use, modify and distribute the software for free or commercially. Keep the copyright and license notices in copies or substantial portions of the software.

Credit next to your download buttons is optional. To add it, paste this line **after** the closing WhereIsMyEXE comment so automatic updates preserve it.

```markdown
Made with [WhereIsMyEXE](https://github.com/cuk3/WhereIsMyEXE) by [cuk3](https://github.com/cuk3).
```

Third-party names and marks belong to their owners. This project is independent of GitHub and Microsoft.
