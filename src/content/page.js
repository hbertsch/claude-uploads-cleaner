// All knowledge of claude.ai's DOM lives here (see docs/dom-notes.md). No label texts.
(function () {
  const { ROUTE_FRAGMENT } = UploadsCleaner.config;

  function isUploadedFilesRoute() {
    return location.hash.startsWith(ROUTE_FRAGMENT);
  }

  const HEADING_SELECTOR = 'h1, h2, h3, h4, [role="heading"]';

  // The settings container: the dialog, or the whole page when it has no dialog role (but a table).
  function findSettingsRoot() {
    return (
      document.querySelector('[role="dialog"]') ??
      (document.querySelector("table[aria-label]") ? document.body : null)
    );
  }

  // A heading element, or else the leaf element that carries the table's own aria-label as text.
  // The label is read from the page, not written here, so it works in every interface language.
  function findHeadingIn(container, table) {
    const heading = container.querySelector(HEADING_SELECTOR);
    if (heading) return heading;
    const title = table?.getAttribute("aria-label")?.trim();
    if (!title) return null;
    return (
      [...container.querySelectorAll("*")].find(
        (element) =>
          !table.contains(element) &&
          element.children.length === 0 &&
          element.textContent.trim() === title,
      ) ?? null
    );
  }

  // The panel is the smallest element around the heading and the table. For an empty list there
  // is no table: it is the element around the heading block and the empty-state text.
  function findPanel() {
    const settingsDialog = findSettingsRoot();
    if (!settingsDialog) return null;

    const table = settingsDialog.querySelector("table");
    if (table) {
      let ancestor = table.parentElement;
      while (ancestor && ancestor !== settingsDialog && !findHeadingIn(ancestor, table)) {
        ancestor = ancestor.parentElement;
      }
      return ancestor === settingsDialog ? null : ancestor;
    }

    // The dialog's own title is a heading too and comes first; the panel's heading is the last one.
    const heading = [...settingsDialog.querySelectorAll(HEADING_SELECTOR)].at(-1);
    if (!heading) return null;
    let headingBlock = heading.parentElement;
    while (headingBlock.parentElement?.children.length === 1) {
      headingBlock = headingBlock.parentElement;
    }
    return headingBlock.parentElement === settingsDialog ? null : headingBlock.parentElement;
  }

  function findHeading(panel) {
    return findHeadingIn(panel, panel.querySelector("table"));
  }

  // A row is a row of the list when it has a file name or a trash button. Loading placeholder rows
  // have neither and are skipped. Some files have no name, so the name alone cannot decide this.
  function findRows(panel) {
    return [...panel.querySelectorAll("tbody > tr")].filter(
      (row) => readFileName(row) || findTrashButton(row),
    );
  }

  // The name sits in an element marked FileName, or in a bdi inside a span that is excluded from
  // translation (page of December 2026, issue #13). Older pages: a span with a title.
  function readFileName(row) {
    const nameElement =
      row.querySelector('[data-cds="FileName"] bdi') ??
      row.querySelector('[translate="no"] bdi') ??
      row.querySelector("bdi");
    if (nameElement) return nameElement.textContent.trim();
    return row.querySelector("span[title]")?.title ?? "";
  }

  // The trash button carries data-row-action. Older pages (name in a span with a title) have
  // exactly two buttons per row: the first opens the row's chats, the last one is the trash
  // button. On the current page without the mark it is the one button whose accessible name
  // contains the file name (the label is read from the page, not written here), or the only
  // button of the row. Any other layout is not what we know, so nothing is returned.
  function findTrashButton(row) {
    const marked = row.querySelectorAll("button[data-row-action]");
    if (marked.length === 1) return marked[0];
    const buttons = [...row.querySelectorAll("button")];
    const isOldLayout = Boolean(row.querySelector("span[title]")) && !row.querySelector("bdi");
    if (isOldLayout) return buttons.length === 2 ? buttons[1] : null;
    const fileName = readFileName(row);
    if (fileName) {
      const named = buttons.filter((button) =>
        (button.getAttribute("aria-label") ?? "").includes(fileName),
      );
      if (named.length === 1) return named[0];
    }
    return buttons.length === 1 ? buttons[0] : null;
  }

  // The confirm dialog is a portal outside the panel. It is the one that names the row's file.
  function findConfirmDialog(row) {
    const fileName = readFileName(row);
    return (
      [...document.querySelectorAll('[role="alertdialog"]')].find((candidate) =>
        candidate.textContent.includes(fileName),
      ) ?? null
    );
  }

  // The destructive button is the last button of the dialog.
  function findConfirmButton(row) {
    const dialog = findConfirmDialog(row);
    return dialog ? ([...dialog.querySelectorAll("button")].at(-1) ?? null) : null;
  }

  // Cancel is the first button of the dialog.
  function findCancelButton(row) {
    return findConfirmDialog(row)?.querySelector("button") ?? null;
  }

  // The only button after the table that is not part of it.
  function findLoadMoreButton(panel) {
    const table = panel.querySelector("table");
    if (!table) return null;
    return (
      [...panel.querySelectorAll("button")].find(
        (button) =>
          !table.contains(button) &&
          Boolean(table.compareDocumentPosition(button) & Node.DOCUMENT_POSITION_FOLLOWING),
      ) ?? null
    );
  }

  // Tells whether the open settings dialog looks like the list described in docs/dom-notes.md:
  // a table with at least one row with a trash button, or an empty state without any button. Rows
  // without a known trash button are never clicked; the run reports them at the end.
  // "unrecognised" also covers a list that is still loading; the caller decides how long to wait.
  function inspectLayout() {
    const dialog = findSettingsRoot();
    if (!dialog) return { state: "absent" };
    const panel = findPanel();
    if (!panel) return { state: "unrecognised", dialog, panel: null };
    const hasTable = Boolean(panel.querySelector("table"));
    const rows = findRows(panel);
    const isRecognised = hasTable
      ? rows.some((row) => findTrashButton(row))
      : !panel.querySelector("button");
    return { state: isRecognised ? "recognised" : "unrecognised", dialog, panel };
  }

  UploadsCleaner.page = {
    isUploadedFilesRoute,
    inspectLayout,
    findPanel,
    findHeading,
    findRows,
    readFileName,
    findTrashButton,
    findConfirmButton,
    findCancelButton,
    findLoadMoreButton,
  };
})();
