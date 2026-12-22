import { afterEach, describe, expect, it } from "vitest";
import { act, cleanup, renderHook } from "@testing-library/react";

import { useAjouts } from "./useAjouts";
import { type ElementDeListe, elementsDe, ids } from "../../../test/listes";

afterEach(cleanup);

const rendre = (lus: ElementDeListe[] | null, relire = async () => true) =>
  renderHook((props) => useAjouts(props.lus, relire), { initialProps: { lus } });

describe("useAjouts", () => {
  it("garde un ajout en fin de liste, sans doublon quand sa page arrive", () => {
    const { result, rerender } = rendre(elementsDe(1));

    act(() => result.current.ajouter({ id: 9 }));
    expect(ids(result.current.elements)).toEqual([1, 9]);

    rerender({ lus: elementsDe(1, 2) });
    expect(ids(result.current.elements)).toEqual([1, 2, 9]);

    rerender({ lus: elementsDe(1, 2, 9, 10) });
    expect(ids(result.current.elements)).toEqual([1, 2, 9, 10]);
  });

  it("garde un élément ajouté avant l'arrivée de la première page", () => {
    const { result, rerender } = rendre(null);
    expect(result.current.elements).toBeNull();

    act(() => result.current.ajouter({ id: 9 }));
    expect(ids(result.current.elements)).toEqual([9]);

    rerender({ lus: elementsDe(1) });
    expect(ids(result.current.elements)).toEqual([1, 9]);
  });

  it("retire par une relecture aboutie les ajouts d'avant elle, pas ceux faits pendant", async () => {
    let aboutir: (arrivee: boolean) => void = () => {};
    const { result } = rendre(
      elementsDe(1),
      () => new Promise<boolean>((resolve) => (aboutir = resolve)),
    );
    // Le `recharger` d'avant l'ajout, comme le garde un masquage lent.
    const { recharger } = result.current;
    act(() => result.current.ajouter({ id: 2 }));
    act(() => void recharger());
    act(() => result.current.ajouter({ id: 3 }));

    await act(async () => aboutir(true));

    expect(ids(result.current.elements)).toEqual([1, 3]);
  });

  it("garde un élément ajouté quand la relecture échoue", async () => {
    const { result } = rendre(elementsDe(1), async () => false);
    act(() => result.current.ajouter({ id: 9 }));

    await act(() => result.current.recharger());

    expect(ids(result.current.elements)).toEqual([1, 9]);
  });
});
