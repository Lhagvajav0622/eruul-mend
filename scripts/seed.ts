import { getDb } from "../src/db";
import { seed } from "../src/db/seed";

seed(getDb())
  .then(() => console.log("Seed дууслаа"))
  .catch((e) => {
    console.error(e);
    process.exit(1);
  });
