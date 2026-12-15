import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./app/App";
import { Recovery } from "./app/Recovery";
import "./app/styles.css";
const root = document.getElementById("root");
if (!root) throw new Error("MemoryLab requires a root element");
createRoot(root).render(
  <StrictMode>
    <Recovery>
      <App />
    </Recovery>
  </StrictMode>,
);
