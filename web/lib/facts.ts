// The facts the long-wait model uses, with the numbers it was trained on.
import type { Json } from "./database.types";

export type Facts = Record<
  "Type" | "Breed1" | "Breed2" | "Gender" | "Color1" | "Color2" | "Color3" | "MaturitySize" | "FurLength" | "Vaccinated" |
  "Dewormed" | "Sterilized" | "Health" | "State" | "Age" | "Quantity", number>;
type Option = [value: number, label: string];

const yesNo: Option[] = [[1, "Yes"], [2, "No"], [3, "Not sure"]];
const colours: Option[] = [[1, "Black"], [2, "Brown"], [3, "Golden"], [4, "Yellow"], [5, "Cream"], [6, "Grey"], [7, "White"]];
export const DOG_BREEDS: Option[] = [[307, "Mixed breed"], [20, "Beagle"], [103, "German Shepherd"], [109, "Golden Retriever"],
  [141, "Labrador Retriever"], [152, "Miniature Pinscher"], [179, "Poodle"], [189, "Rottweiler"], [195, "Schnauzer"], [205, "Shih Tzu"],
  [213, "Spitz"], [218, "Terrier"]];
export const CAT_BREEDS: Option[] = [[266, "Domestic short hair"], [265, "Domestic medium hair"], [264, "Domestic long hair"],
  [299, "Tabby"], [254, "Calico"], [292, "Siamese"], [285, "Persian"], [243, "American Shorthair"], [247, "Bengal"], [283, "Oriental short hair"]];
export const FIELDS: [name: keyof Facts, label: string, options: Option[]][] = [
  ["Gender", "Sex", [[1, "Male"], [2, "Female"], [3, "Mixed group"]]],
  ["Color1", "Main colour", colours],
  ["Color2", "Second colour", [[0, "None"], ...colours]],
  ["MaturitySize", "Grown size", [[1, "Small"], [2, "Medium"], [3, "Large"], [4, "Extra large"]]],
  ["FurLength", "Fur", [[1, "Short"], [2, "Medium"], [3, "Long"]]],
  ["Vaccinated", "Vaccinated", yesNo],
  ["Dewormed", "Dewormed", yesNo],
  ["Sterilized", "Sterilised", yesNo],
  ["Health", "Health", [[1, "Healthy"], [2, "Minor injury or illness"], [3, "Serious injury or illness"]]],
  ["State", "State", [[41336, "Johor"], [41325, "Kedah"], [41367, "Kelantan"], [41401, "Kuala Lumpur"], [41415, "Labuan"],
    [41324, "Melaka"], [41332, "Negeri Sembilan"], [41335, "Pahang"], [41330, "Perak"], [41380, "Perlis"], [41327, "Pulau Pinang"],
    [41345, "Sabah"], [41342, "Sarawak"], [41326, "Selangor"], [41361, "Terengganu"]]],
];
export const START: Facts = { Type: 1, Breed1: 307, Breed2: 0, Gender: 1, Color1: 2, Color2: 0, Color3: 0, MaturitySize: 2, FurLength: 1,
  Vaccinated: 3, Dewormed: 3, Sterilized: 3, Health: 1, State: 41326, Age: 12, Quantity: 1 };

export const asFacts = (json: Json) => json as unknown as Facts;
const label = (name: keyof Facts, f: Facts) => FIELDS.find(([n]) => n === name)?.[2].find(([v]) => v === f[name])?.[1] ?? "";
export function describe(json: Json): string {
  const f = asFacts(json);
  const age = f.Age < 24 ? `${f.Age} ${f.Age === 1 ? "month" : "months"}` : `${Math.floor(f.Age / 12)} years`;
  const sex = f.Gender === 3 ? "" : label("Gender", f).toLowerCase() + " ";
  return `${age} old, ${sex}${f.Type === 1 ? "dog" : "cat"}, ${label("State", f)}`;
}
