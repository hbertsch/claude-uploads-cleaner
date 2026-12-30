// The delete loop: clicks through the page like a user would.
(function () {
  const { page, config } = UploadsCleaner;

  // Resolves with the first truthy result of condition(), or null after timeoutMilliseconds. The
  // condition is checked right away and after every change of the page, so nothing is polled.
  function waitFor(condition, timeoutMilliseconds) {
    return new Promise((resolve) => {
      const immediateResult = condition();
      if (immediateResult) {
        resolve(immediateResult);
        return;
      }
      const observer = new MutationObserver(() => {
        const result = condition();
        if (result) finish(result);
      });
      const timer = setTimeout(() => finish(null), timeoutMilliseconds);
      function finish(result) {
        observer.disconnect();
        clearTimeout(timer);
        resolve(result);
      }
      observer.observe(document.body, { childList: true, subtree: true });
    });
  }

  function findCurrentRows() {
    const panel = page.findPanel();
    return panel ? page.findRows(panel) : [];
  }

  function findCurrentLoadMoreButton() {
    const panel = page.findPanel();
    return panel ? page.findLoadMoreButton(panel) : null;
  }

  function sleep(milliseconds) {
    return new Promise((resolve) => setTimeout(resolve, milliseconds));
  }

  // The row to try again after a failed try: the same row if it is still there, else a deletable row
  // with the same name. A project file can have the same name, and it cannot be deleted here.
  function findRowForRetry(previousRow, fileName) {
    const rows = findCurrentRows().filter((row) => page.readFileName(row) === fileName);
    if (rows.includes(previousRow)) return previousRow;
    return rows.find(isDeletable) ?? null;
  }

  // One try: click trash, click confirm, wait until the row leaves the page.
  async function tryDeleteRow(row) {
    // A confirm dialog of the previous file may still be closing; a click before that is ignored.
    await waitFor(
      () => !document.querySelector('[role="alertdialog"]'),
      config.CONFIRM_DIALOG_TIMEOUT_MS,
    );
    if (!row.isConnected) return false;
    const trashButton = page.findTrashButton(row);
    if (!trashButton) return false;
    trashButton.click();
    const confirmButton = await waitFor(
      () => page.findConfirmButton(row),
      config.CONFIRM_DIALOG_TIMEOUT_MS,
    );
    if (!confirmButton) return false;
    confirmButton.click();
    return Boolean(await waitFor(() => !row.isConnected, config.ROW_REMOVAL_TIMEOUT_MS));
  }

  // After a failed try the dialog is closed, the run waits (the wait doubles with every failed
  // try) and checks by file name whether the file went away after all. That counts as deleted.
  // The file is tried MAX_RETRIES_PER_FILE + 1 times in total.
  async function deleteRow(row) {
    const fileName = page.readFileName(row);
    let currentRow = row;
    let backoffMilliseconds = config.RETRY_BACKOFF_MS;
    for (let attempt = 0; attempt <= config.MAX_RETRIES_PER_FILE; attempt++) {
      if (await tryDeleteRow(currentRow)) return true;
      page.findCancelButton(currentRow)?.click();
      await sleep(backoffMilliseconds);
      backoffMilliseconds *= 2;
      currentRow = findRowForRetry(currentRow, fileName);
      if (!currentRow) return true;
    }
    return false;
  }

  // Right after the last row of a page was deleted, the page may answer the load-more click with nothing
  // for a while, so the click is repeated after LOAD_MORE_PAUSE_MS. The list is finished only when the button is gone.
  // Rows that cannot be deleted stay on the page, so "loaded" means more rows than before.
  async function loadNextPage(shouldStop) {
    for (let attempt = 0; attempt <= config.MAX_RETRIES_PER_FILE; attempt++) {
      if (shouldStop() || hasLeftTheList()) return "stopped";
      const loadMoreButton = findCurrentLoadMoreButton();
      if (!loadMoreButton) return "finished";
      const rowCountBefore = findCurrentRows().length;
      loadMoreButton.click();
      await waitFor(
        () => findCurrentRows().length > rowCountBefore || !findCurrentLoadMoreButton(),
        config.LOAD_MORE_PAUSE_MS,
      );
      if (findCurrentRows().length > rowCountBefore) return "loaded";
      if (!findCurrentLoadMoreButton()) return "finished";
    }
    return "failed";
  }

  // Files of a project cannot be deleted here: the page disables their trash button and allows the
  // deletion only in the project's own settings. Such rows are skipped.
  function isDeletable(row) {
    const trashButton = page.findTrashButton(row);
    return (
      Boolean(trashButton) &&
      !trashButton.disabled &&
      trashButton.getAttribute("aria-disabled") !== "true"
    );
  }

  // skippedCount: project files. unrecognisedCount: rows without a known trash button.
  function countRemainingRows() {
    const rows = findCurrentRows();
    const recognisedRows = rows.filter((row) => page.findTrashButton(row));
    return {
      skippedCount: recognisedRows.filter((row) => !isDeletable(row)).length,
      unrecognisedCount: rows.length - recognisedRows.length,
    };
  }

  // The user also ends the run by leaving the route or closing the settings dialog.
  function hasLeftTheList() {
    return !page.isUploadedFilesRoute() || !page.findPanel();
  }

  // Returns the number of deleted files, why the loop ended ("finished", "stopped" or "failed") and
  // how many files were left on the page (see countRemainingRows).
  async function deleteAllFiles({ onProgress, shouldStop }) {
    let deletedCount = 0;

    while (true) {
      if (shouldStop() || hasLeftTheList()) return { deletedCount, outcome: "stopped" };

      // The first deletable row. With none left on the page the next page is loaded, and without a
      // next page the run is finished.
      const deletableRow = findCurrentRows().find(isDeletable);
      if (!deletableRow) {
        const outcome = await loadNextPage(shouldStop);
        if (outcome === "loaded") continue;
        return { deletedCount, outcome, ...countRemainingRows() };
      }

      const wasDeleted = await deleteRow(deletableRow);
      if (!wasDeleted) return { deletedCount, outcome: "failed" };
      deletedCount++;
      onProgress(deletedCount);
    }
  }

  UploadsCleaner.runner = { deleteAllFiles };
})();
