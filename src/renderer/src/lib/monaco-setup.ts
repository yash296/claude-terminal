// Use the locally-installed monaco-editor package instead of jsdelivr CDN
// (CDN load is blocked by our CSP). Wire up the language workers so syntax
// highlighting + intellisense don't fall back to the main thread.
import { loader } from '@monaco-editor/react'
import * as monaco from 'monaco-editor'
import editorWorker from 'monaco-editor/esm/vs/editor/editor.worker?worker'
import jsonWorker from 'monaco-editor/esm/vs/language/json/json.worker?worker'
import cssWorker from 'monaco-editor/esm/vs/language/css/css.worker?worker'
import htmlWorker from 'monaco-editor/esm/vs/language/html/html.worker?worker'
import tsWorker from 'monaco-editor/esm/vs/language/typescript/ts.worker?worker'

;(self as unknown as { MonacoEnvironment: monaco.Environment }).MonacoEnvironment = {
  getWorker(_workerId, label) {
    switch (label) {
      case 'json': return new jsonWorker()
      case 'css':
      case 'scss':
      case 'less': return new cssWorker()
      case 'html':
      case 'handlebars':
      case 'razor': return new htmlWorker()
      case 'typescript':
      case 'javascript': return new tsWorker()
      default: return new editorWorker()
    }
  }
}

loader.config({ monaco })
// Pre-init so the first file open doesn't pay the load cost.
void loader.init()
