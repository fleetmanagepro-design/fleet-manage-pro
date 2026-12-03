/** Comments (decisions of 12/03/2026, PRODUCT_SPEC §4.15): on drivers, trucks, trailers and loads. */
export const COMMENT_ENTITIES = ["driver", "truck", "trailer", "load"] as const;
export type CommentEntity = (typeof COMMENT_ENTITIES)[number];

export const COMMENT_COLUMN = {
  driver: "driver_id",
  truck: "truck_id",
  trailer: "trailer_id",
  load: "load_id",
} as const satisfies Record<CommentEntity, string>;

export const MAX_COMMENT_LENGTH = 2000;
