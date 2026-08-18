const fs = require("fs");
const pkg = require("../node_modules/prettier/package.json");
const line =
  "CI_TEST_MARKER=executed::prettier@" +
  pkg.version +
  "::runner=" +
  (process.env.RUNNER_NAME || "local");
console.log(line);
if (process.env.GITHUB_STEP_SUMMARY) {
  fs.appendFileSync(
    process.env.GITHUB_STEP_SUMMARY,
    "## CI_TEST_MARKER executed\n\n`" + line + "`\n"
  );
}