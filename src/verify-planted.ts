import { askClaudeCode } from "./judge/ask-claude-code.ts";
import {
  compareWithRightAnswers,
  PRACTICE_APP,
} from "./planted/right-answers.ts";
import { scan } from "./scan.ts";

const RUNS_FOLDER = "runs";

try {
  const { judged, reportPath } = await scan(
    PRACTICE_APP,
    askClaudeCode,
    RUNS_FOLDER,
  );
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
