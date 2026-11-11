// Imported by main.js right after env.js. ES modules run in import order, so putting the
// installation in a module of its own makes it active before the rest of the app loads.
import { installUnhandledRejectionHandler } from "./process_safety.js";

installUnhandledRejectionHandler();
