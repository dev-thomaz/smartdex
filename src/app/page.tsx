import { GameLibrary } from "@/features/library/components/game-library";
import { getLibraryCards } from "@/features/library/library";

export default function HomePage() {
  return <GameLibrary cards={getLibraryCards()} />;
}
