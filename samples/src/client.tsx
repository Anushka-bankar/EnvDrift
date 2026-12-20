// Sample frontend file (TSX).
export const API = import.meta.env.VITE_API_URL as string;   // not in any config -> finding
export const Banner = () => <p>{import.meta.env.MODE}</p>;   // built-in, never flagged
