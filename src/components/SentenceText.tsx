import { Fragment } from "react";
import { splitProse } from "@/lib/readable-prose";

/** Inline-friendly paragraph formatting that preserves all sentence text. */
export function SentenceText({ text }: { text: string | null | undefined }) {
  if (!text) return null;
  return <>{splitProse(text).map((line, index) => <Fragment key={index}>{index > 0 && <br />}{line}</Fragment>)}</>;
}
