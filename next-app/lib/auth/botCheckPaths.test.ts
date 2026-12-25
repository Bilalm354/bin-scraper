import fs from "node:fs";
import path from "node:path";
import { BOT_CHECK_PATHS } from "./botCheckPaths";

const APP_DIR = path.resolve(__dirname, "../../app");

function pagesWithSignUpForm(): string[] {
  return fs
    .readdirSync(APP_DIR, { recursive: true, encoding: "utf8" })
    .filter((file) => path.basename(file) === "page.tsx")
    .filter((file) =>
      fs.readFileSync(path.join(APP_DIR, file), "utf8").includes("<SignUpForm")
    )
    .map((file) => {
      const dir = path.dirname(file).split(path.sep).join("/");
      return dir === "." ? "/" : `/${dir}`;
    });
}

const isCovered = (page: string) =>
  BOT_CHECK_PATHS.some((p) =>
    p.endsWith("*") ? page.startsWith(p.slice(0, -1)) : page === p
  );

describe("BOT_CHECK_PATHS", () => {
  it("covers every page with the sign-up form, or its visitors are blocked", () => {
    const pages = pagesWithSignUpForm();
    expect(pages).toEqual(expect.arrayContaining(["/", "/bins/[council]"]));
    expect(pages.filter((page) => !isCovered(page))).toEqual([]);
  });
});
