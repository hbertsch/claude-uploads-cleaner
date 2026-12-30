// Rows that stay on the page: project files with a disabled trash button and rows the extension
// does not recognise. The run must go on to the other files and say what is left.
import { test, expect } from "./fixtures.mjs";
import { installClaudeMock, UPLOADED_FILES_URL } from "../mock/claude-mock.mjs";

const BUTTON_SELECTOR = "#uploads-cleaner-button";
const MESSAGE_SELECTOR = "#uploads-cleaner-message";
const FILE_COUNT = 6;
const PROJECT_FILES_MESSAGE =
  "1 files were skipped: files of a project can only be deleted in the project.";

async function openList(context, page, mockOptions = {}) {
  await installClaudeMock(context, {
    fileCount: FILE_COUNT,
    locale: "en-2026-12",
    ...mockOptions,
  });
  await page.goto(UPLOADED_FILES_URL);
  await expect(page.locator(BUTTON_SELECTOR)).toBeVisible();
}

async function startRun(page) {
  await page.locator(BUTTON_SELECTOR).click();
  await page.getByRole("button", { name: "Yes, delete everything" }).click();
}

function readDeletionLog(page) {
  return page.evaluate(() => window.__deletionLog);
}

test("a project file is skipped and the files of the next page are deleted", async ({
  context,
  page,
}) => {
  await openList(context, page, { pageSize: 4 });
  await page.evaluate(() => {
    document.querySelectorAll("tbody > tr")[1].querySelector("button").disabled = true;
  });
  await startRun(page);

  await expect(page.locator(MESSAGE_SELECTOR)).toContainText("Done: 5 files deleted");
  await expect(page.locator(MESSAGE_SELECTOR)).toContainText(PROJECT_FILES_MESSAGE);
  expect(await readDeletionLog(page)).not.toContain("dummy-002.txt");
});

test("a file whose row is not recognised is left alone and reported", async ({ context, page }) => {
  await openList(context, page);
  await page.evaluate(() => {
    document.querySelectorAll("tbody > tr")[2].querySelector("button").remove();
  });
  await startRun(page);

  await expect(page.locator(MESSAGE_SELECTOR)).toContainText("Done: 5 files deleted");
  await expect(page.locator(MESSAGE_SELECTOR)).toContainText(
    "1 files were left: the extension did not recognise their rows.",
  );
  expect(await readDeletionLog(page)).not.toContain("dummy-003.txt");
});

test("a retry does not switch to a project file with the same name", async ({ context, page }) => {
  await openList(context, page, {
    failure: { afterDeletes: 0, mode: "error-toast", failedAttempts: 1 },
  });
  await page.evaluate(() => {
    const projectRow = document.querySelector("tbody > tr");
    projectRow.querySelector("bdi").textContent = "dummy-002.txt";
    projectRow.querySelector("button").disabled = true;
  });
  await startRun(page);

  await expect(page.locator(MESSAGE_SELECTOR)).toContainText("Done: 5 files deleted", {
    timeout: 30_000,
  });
  await expect(page.locator(MESSAGE_SELECTOR)).toContainText(PROJECT_FILES_MESSAGE);
});
