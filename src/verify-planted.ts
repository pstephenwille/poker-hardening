import { databaseUrl, openDatabase } from "./database/open-database.ts";
import { askClaudeCode } from "./judge/ask-claude-code.ts";
import {
  compareWithRightAnswers,
  PRACTICE_APP,
} from "./planted/right-answers.ts";
import { scan } from "./scan.ts";

const RUNS_FOLDER = "runs";

async function scanPracticeApp() {
  const database = await openDatabase(databaseUrl(process.env));
  try {
    return await scan({
      directory: PRACTICE_APP,
      askClaude: askClaudeCode,
      database,
      runsFolder: RUNS_FOLDER,
    });
  } finally {
    await database.end();
  }
}

try {
  const { judged, reportPath } = await scanPracticeApp();
  const comparisons = compareWithRightAnswers(judged);
  const isEveryAnswerRight = comparisons.every(
    ({ rightAnswer, scanAnswer }) => rightAnswer === scanAnswer,
  );
  console.table(comparisons);
  console.log(`Report: ${reportPath}`);
  process.exitCode = isEveryAnswerRight ? 0 : 1;
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
