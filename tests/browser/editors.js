// Test page: the kinds of message boxes the chat sites use. ChatGPT and Claude are built on ProseMirror, Gemini on Quill.
import { baseKeymap } from "prosemirror-commands";
import { history, undo } from "prosemirror-history";
import { keymap } from "prosemirror-keymap";
import { schema } from "prosemirror-schema-basic";
import { EditorState } from "prosemirror-state";
import { EditorView } from "prosemirror-view";
import Quill from "quill";

const box = document.getElementById("box");
if (location.hostname === "gemini.google.com") {
  const quill = new Quill(box, { modules: { toolbar: false } });
  // Like the real one: pasted "- " lines become a list and lose their dash.
  const Delta = Quill.import("delta"), convert = quill.clipboard.convert.bind(quill.clipboard);
  quill.clipboard.convert = (data, formats) => {
    if (data.html || !/^- /m.test(data.text || "")) return convert(data, formats);
    return data.text.split("\n").reduce((d, line) => (line.startsWith("- ") ? d.insert(line.slice(2)).insert("\n", { list: "bullet" }) : d.insert(line + "\n")), new Delta());
  };
  window.model = () => quill.getText().trimEnd();
} else if (location.hostname === "plain.example") {
  const area = document.createElement("textarea");
  area.style.width = "100%";
  box.append(area);
  let value = ""; // like React: only input events count
  area.addEventListener("input", () => { value = area.value; });
  window.model = () => value;
} else {
  const view = new EditorView(box, { state: EditorState.create({ schema, plugins: [history(), keymap({ "Mod-z": undo }), keymap(baseKeymap)] }) });
  window.model = () => view.state.doc.textBetween(0, view.state.doc.content.size, "\n", "\n");
}
// A nosy page: records what it can see of the extension.
window.keys = [];
window.addEventListener("keydown", (e) => { if (!box.contains(e.target)) window.keys.push(e.key); });
