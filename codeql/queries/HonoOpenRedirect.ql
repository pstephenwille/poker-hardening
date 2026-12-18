/**
 * @name Server-side URL redirect, with input from model packs
 * @description CodeQL's own server-side URL redirect query, which also takes input
 *              declared in a model pack. The query as shipped takes input only from
 *              frameworks modeled in CodeQL's own libraries, and Hono isn't one.
 * @kind path-problem
 * @problem.severity warning
 * @security-severity 6.1
 * @id poker-hardening/server-side-unvalidated-url-redirection
 * @tags security
 *       external/cwe/cwe-601
 */

import javascript
import semmle.javascript.security.dataflow.ServerSideUrlRedirectCustomizations
import semmle.javascript.security.dataflow.ServerSideUrlRedirectQuery
import ServerSideUrlRedirectFlow::PathGraph

class InputFromModelPack extends ServerSideUrlRedirect::Source instanceof RemoteFlowSource { }

from ServerSideUrlRedirectFlow::PathNode source, ServerSideUrlRedirectFlow::PathNode sink
where ServerSideUrlRedirectFlow::flowPath(source, sink)
select sink.getNode(), source, sink, "Untrusted URL redirection depends on a $@.", source.getNode(),
  "user-provided value"
