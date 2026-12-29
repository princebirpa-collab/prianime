import FluidCursor,{useCursorPrefs} from "./FluidCursor.jsx";
export default function GlobalFluidCursor(){const [prefs]=useCursorPrefs();return <FluidCursor enabled={prefs.cursorEnabled} rainbow={prefs.cursorRainbow} color={prefs.cursorColor} preset="balanced" autoDegrade zIndex={40}/>;}
