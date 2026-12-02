import { notFound } from "next/navigation";

// Unknown paths under a locale get the translated 404 page instead of the bare root fallback.
export default function CatchAll() {
  notFound();
}
