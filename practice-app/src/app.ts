import { Hono } from "hono";
import { localPath } from "./local-path.ts";
import { Mailbox } from "./mailbox.ts";
import { sameAppPath } from "./same-app-path.ts";

const HOME = "/";
const mailbox = new Mailbox();

export const app = new Hono()
  .get("/continue", (c) => {
    const next = c.req.query("next") ?? HOME;
    return c.redirect(next);
  })
  .get("/welcome", (c) => c.redirect(localPath(c.req.query("next"))))
  .get("/account", (c) => {
    const destination = sameAppPath(c.req.query("next"));
    return c.redirect(destination);
  })
  .get("/help", (c) => c.redirect("/support"))
  .get("/forward-mail", (c) => {
    mailbox.redirect(c.req.query("to") ?? "");
    return c.text("Mail forwarding updated");
  });
