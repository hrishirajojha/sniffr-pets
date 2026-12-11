import { PetFrame } from "./PetFrame";

// every pet photo sits in a notepad frame; this keeps the old <Sticker> call sites working
export const Sticker = ({ pet, size = 200, className = "", testId }) => {
  const kind = size <= 110 ? "sm" : size <= 240 ? "md" : "lg";
  return <PetFrame pet={pet} size={kind} testId={testId} className={className} style={{ "--pf-w": `${Math.round(size * (size <= 110 ? 0.9 : 1))}px` }} />;
};
