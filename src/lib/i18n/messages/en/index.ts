import { common } from "./common";
import { publicCopy } from "./public";
import { auth } from "./auth";
import { guide } from "./guide";
import { agency } from "./agency";
import { admin } from "./admin";
import { notifications } from "./notify";

export const en = {
  ...common,
  ...publicCopy,
  ...auth,
  ...guide,
  ...agency,
  ...admin,
  ...notifications,
};

// Keys are strongly typed; values are widened to string so translations are not
// forced to reuse the English literal.
export type Dict = { [K in keyof typeof en]: string };
