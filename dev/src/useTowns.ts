import { useCallback, useEffect, useState } from "react";
import type { Town } from "../../shared/towns";
import { useSession } from "./session";

// The towns E-Laag covers, hidden ones included, read once when a screen opens. Screens use it
// to name towns and to offer them in the place and event editors. Until the list arrives (or if
// it can't load) it's empty, and a town shows by its id.
export function useTowns(): { towns: Town[]; nameOf: (id: string) => string } {
  const { api } = useSession();
  const [towns, setTowns] = useState<Town[]>([]);
  useEffect(() => {
    let live = true;
    api
      .listTowns()
      .then((list) => live && Array.isArray(list?.towns) && setTowns(list.towns))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [api]);
  const nameOf = useCallback((id: string) => towns.find((x) => x.id === id)?.name ?? id, [towns]);
  return { towns, nameOf };
}
