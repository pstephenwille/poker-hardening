import { Hono } from "hono";
import { localPath } from "./local-path.ts";

const HOME = "/";

export const app = new Hono()
  .get("/continue", (c) => {
    const next = c.req.query("next") ?? HOME;
    return c.redirect(next);
  })
  .get("/welcome", (c) => c.redirect(localPath(c.req.query("next"))));
