import type pg from "pg";
import { databaseUrl, openDatabase } from "./database/open-database.ts";
import { askClaudeCode } from "./judge/ask-claude-code.ts";
import {
  compareFrontendWithRightAnswers,
  PRACTICE_FRONTEND,
} from "./planted/practice-frontend-cases.ts";
import {
  compareWithRightAnswers,
  PRACTICE_APP,
} from "./planted/right-answers.ts";
import { type ScanResult, scan } from "./scan.ts";

const RUNS_FOLDER = "runs";

interface Answers {
  rightAnswer: string;
  scanAnswer: string;
}

const scanOf = (directory: string, database: pg.Pool): Promise<ScanResult> =>
  scan({
    directory,
    askClaude: askClaudeCode,
    database,
    runsFolder: RUNS_FOLDER,
  });

function showComparison(
  title: string,
  comparisons: Answers[],
  reportPath: string,
): boolean {
  console.log(title);
  console.table(comparisons);
  console.log(`Report: ${reportPath}\n`);
  return comparisons.every(
    ({ rightAnswer, scanAnswer }) => rightAnswer === scanAnswer,
  );
}

async function verifyPracticeApps(): Promise<boolean> {
  const database = await openDatabase(databaseUrl(process.env));
  try {
    const app = await scanOf(PRACTICE_APP, database);
    const frontend = await scanOf(PRACTICE_FRONTEND, database);
    const isAppRight = showComparison(
      "Practice app",
      compareWithRightAnswers(app.judged),
      app.reportPath,
    );
    const isFrontendRight = showComparison(
      "Practice frontend",
      compareFrontendWithRightAnswers(frontend.judged),
      frontend.reportPath,
    );
    return isAppRight && isFrontendRight;
  } finally {
    await database.end();
  }
}

try {
  process.exitCode = (await verifyPracticeApps()) ? 0 : 1;
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
