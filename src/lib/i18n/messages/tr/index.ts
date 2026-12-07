import type { Dict } from "../en";
import { common } from "./common";
import { publicCopy } from "./public";
import { auth } from "./auth";
import { guide } from "./guide";
import { agency } from "./agency";
import { admin } from "./admin";
import { notifications } from "./notify";

export const tr: Dict = {
  ...common,
  ...publicCopy,
  ...auth,
  ...guide,
  ...agency,
  ...admin,
  ...notifications,
};
