import { createRoot } from "react-dom/client";
import { createBrowserRouter, RouterProvider } from "react-router";
import { ContinueButton } from "./continue-button.tsx";
import { EscapedNote } from "./escaped-note.tsx";
import { ExternalLink } from "./external-link.tsx";
import { Greeting } from "./greeting.tsx";
import { PhotoCaption } from "./photo-caption.tsx";
import { ProfileBio } from "./profile-bio.tsx";
import { ResumeReading } from "./resume-reading.tsx";
import { ReturnButton } from "./return-button.tsx";
import { SearchSummary } from "./search-summary.tsx";
import { SectionTitle } from "./section-title.tsx";
import { SignOutButton } from "./sign-out-button.tsx";
import { StayInApp } from "./stay-in-app.tsx";
import { ThemeLabel } from "./theme-label.tsx";

const router = createBrowserRouter([
  { path: "/bio", element: <ProfileBio /> },
  { path: "/hello", element: <Greeting /> },
  { path: "/note", element: <EscapedNote /> },
  { path: "/photo", element: <PhotoCaption /> },
  { path: "/section", element: <SectionTitle /> },
  { path: "/continue", element: <ContinueButton /> },
  { path: "/return/:destination", element: <ReturnButton /> },
  { path: "/stay", element: <StayInApp /> },
  { path: "/resume", element: <ResumeReading /> },
  { path: "/links", element: <ExternalLink /> },
  { path: "/theme", element: <ThemeLabel /> },
  { path: "/search", element: <SearchSummary /> },
  { path: "/sign-out", element: <SignOutButton /> },
]);

const page = document.getElementById("root");
if (page) {
  createRoot(page).render(<RouterProvider router={router} />);
}
