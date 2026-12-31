# Changelog

All notable changes to this project are documented in this file. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses
[Semantic Versioning](https://semver.org/).

## [Unreleased]

## [1.0.2] - 2026-12-31

### Fixed

- The list is recognised again on the current claude.ai page: the file name is read from the element marked `FileName`, the trash button from its `data-row-action` attribute, and the heading is found by the table's own label when the page has no heading element.
- The list is also recognised when the page carries neither mark (#13): the file name is then read from the `bdi` element of the row, and the trash button is the one button whose accessible name contains the file name, or the only button of the row.
- Files without a name no longer hide the list from the extension.
- Files of a project are skipped instead of stopping the run. The page disables their trash button, because they can only be deleted in the project. The run goes on to the next page and "Done" says how many files were skipped.
- The run waits for the previous confirm dialog to close and gives a row 8 seconds to leave the page.
- "Done" says how many files were left because the extension did not recognise their rows. They are never clicked.
- After a failed try the run stays with the same file, even if a project file has the same name.

## [1.0.1] - 2026-11-02

### Fixed

- Button text and border are readable on light and dark pages.

### Changed

- README shows the demo GIF on top and fewer images.

### Added

- Tests that run the packaged extension in installed Chrome and Brave.

## [1.0.0] - 2026-11-02

### Added

- Button on Settings > Privacy > Uploaded files that deletes all uploaded files, in any interface language.
- Inline second confirmation instead of a native dialog.
- Live progress with count, elapsed time and files per second, and a Stop button.
- Retries with backoff for failed deletions and a clear message when claude.ai refuses.
- Message and no deletion when the page layout is not recognised.
- Packages for Chrome, Brave and Edge, and for Firefox.
