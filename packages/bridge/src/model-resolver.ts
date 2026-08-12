import { Cursor } from "@cursor/sdk";

export interface ModelCatalog {
  list(apiKey: string): Promise<Array<{ id: string }>>;
}

/**
 * Live catalog backed by `Cursor.models.list()`.
 */
export class CursorModelCatalog implements ModelCatalog {
  async list(apiKey: string): Promise<Array<{ id: string }>> {
    const models = await Cursor.models.list({ apiKey });
    return models.map((model) => ({ id: model.id }));
  }
}

/**
 * Picks a model id: explicit config wins if present in the catalog;
 * otherwise prefers `auto`, then `auto-smart`, then the first catalog entry.
 */
export async function resolveModelId(
  apiKey: string,
  preferred: string | undefined,
  catalog: ModelCatalog = new CursorModelCatalog(),
): Promise<string> {
  const models = await catalog.list(apiKey);
  const ids = models.map((m) => m.id);

  if (preferred) {
    if (ids.includes(preferred) || ids.length === 0) {
      return preferred;
    }
    throw new Error(
      `Configured modelId "${preferred}" is not in the Cursor model catalog. Available: ${ids.join(", ")}`,
    );
  }

  for (const candidate of ["auto", "auto-smart"]) {
    if (ids.includes(candidate)) {
      return candidate;
    }
  }

  const first = ids[0];
  if (!first) {
    throw new Error("Cursor model catalog is empty for this API key");
  }
  return first;
}
