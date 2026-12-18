import { tidyText } from "./tidy-text.ts";

const GOODBYE_PAGE = "/goodbye";

export function SignOutButton() {
  return (
    <button
      type="button"
      onClick={() => window.location.assign(tidyText(GOODBYE_PAGE))}
    >
      Sign out
    </button>
  );
}
