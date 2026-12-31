// The markup reported in issue #13 (December 2026): the file name is in a bdi, each row has one
// button and the capture has no data- attributes, so only the structure can be used.
import { test, expect } from "./fixtures.mjs";
import { installClaudeMock, UPLOADED_FILES_URL } from "../mock/claude-mock.mjs";

const BUTTON_SELECTOR = "#uploads-cleaner-button";
const MESSAGE_SELECTOR = "#uploads-cleaner-message";
const LAYOUT_MESSAGE_SELECTOR = "#uploads-cleaner-layout-message";
const LOCALE = "en-2026-12";
const FILE_COUNT = 6;
// A page size below the file count makes the run cross a "Load more".
const PAGE_SIZE = 4;

test("deletes all files on the markup of December 2026", async ({ context, page }) => {
  test.setTimeout(60_000);
  await installClaudeMock(context, { fileCount: FILE_COUNT, pageSize: PAGE_SIZE, locale: LOCALE });
  await page.goto(UPLOADED_FILES_URL);

  await page.locator(BUTTON_SELECTOR).click();
  await page.getByRole("button", { name: "Yes, delete everything" }).click();
  await expect(page.locator(MESSAGE_SELECTOR)).toHaveText(
    new RegExp(`^Done: ${FILE_COUNT} files deleted in \\d\\d:\\d\\d\\.$`),
  );

  const deletionLog = await page.evaluate(() => window.__deletionLog);
  expect(deletionLog).toHaveLength(FILE_COUNT);
  expect(new Set(deletionLog).size).toBe(FILE_COUNT);
});

test("rows without a button on the markup of December 2026 are an unknown layout", async ({
  context,
  page,
}) => {
  await installClaudeMock(context, {
    fileCount: 3,
    locale: LOCALE,
    breakLayout: "remove-trash-buttons",
  });
  await page.goto(UPLOADED_FILES_URL);

  await expect(page.locator(LAYOUT_MESSAGE_SELECTOR)).toContainText(
    "Layout not recognised. Nothing was deleted.",
    { timeout: 15_000 },
  );
  await expect(page.locator(BUTTON_SELECTOR)).toHaveCount(0);
  expect(await page.evaluate(() => window.__deletionLog)).toEqual([]);
});
