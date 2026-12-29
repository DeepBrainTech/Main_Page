import type { TestLevel } from "../testGames";
import { shuffle } from "../focus/conflictMetrics";

export const options = ["valid", "invalid", "undetermined"] as const;
export type Answer = typeof options[number];
export type Statement = [quantifier: "all" | "no" | "some" | "someNot", subject: string, predicate: string];
export type Question = [premise1: Statement, premise2: Statement, conclusion: Statement, answer: Answer];

export const examples: Question[] = [
  [["all","roses","flowers"], ["all","flowers","plants"], ["all","roses","plants"], "valid"],
  [["some","roses","flowers"], ["no","flowers","plants"], ["some","roses","plants"], "invalid"],
  [["all","roses","flowers"], ["some","flowers","plants"], ["some","roses","plants"], "undetermined"],
];

// Keep the source order within each level. Level 2 items 17 and 29 only
// exclude a subset, so the remaining members could satisfy the conclusion.
export const bank: Record<TestLevel, Question[]> = {
  1: [
    [["all","tulips","flowers"], ["all","flowers","plants"], ["all","tulips","plants"], "valid"],
    [["all","pencils","tools"], ["no","tools","animals"], ["no","pencils","animals"], "valid"],
    [["all","boats","vehicles"], ["all","cars","vehicles"], ["all","boats","cars"], "undetermined"],
    [["no","lamps","tables"], ["all","desks","tables"], ["no","lamps","desks"], "valid"],
    [["all","drums","instruments"], ["no","instruments","books"], ["some","drums","books"], "invalid"],
    [["all","kites","toys"], ["all","balls","toys"], ["no","kites","balls"], "undetermined"],
    [["no","cups","plates"], ["all","mugs","cups"], ["some","mugs","plates"], "invalid"],
    [["all","books","items"], ["no","items","clouds"], ["some","books","clouds"], "invalid"],
    [["all","tokens","coins"], ["all","coins","objects"], ["all","tokens","objects"], "valid"],
    [["all","chairs","furniture"], ["all","stools","furniture"], ["all","furniture","chairs"], "undetermined"],
    [["all","sparrows","birds"], ["all","birds","animals"], ["all","sparrows","animals"], "valid"],
    [["all","spoons","utensils"], ["no","utensils","vehicles"], ["no","spoons","vehicles"], "valid"],
    [["all","apples","fruits"], ["all","oranges","fruits"], ["all","apples","oranges"], "undetermined"],
    [["no","windows","doors"], ["all","gates","doors"], ["no","windows","gates"], "valid"],
    [["all","violins","instruments"], ["no","instruments","vegetables"], ["some","violins","vegetables"], "invalid"],
    [["all","rabbits","animals"], ["all","horses","animals"], ["no","rabbits","horses"], "undetermined"],
    [["no","boxes","bags"], ["all","cartons","boxes"], ["some","cartons","bags"], "invalid"],
    [["all","cookies","foods"], ["no","foods","machines"], ["some","cookies","machines"], "invalid"],
    [["all","badges","objects"], ["all","objects","things"], ["all","badges","things"], "valid"],
    [["all","sofas","furniture"], ["all","beds","furniture"], ["all","furniture","beds"], "undetermined"],
    [["all","dolphins","swimmers"], ["all","swimmers","movers"], ["all","dolphins","movers"], "valid"],
    [["no","notebooks","bottles"], ["all","journals","notebooks"], ["no","journals","bottles"], "valid"],
    [["all","scarves","clothing"], ["all","jackets","clothing"], ["some","scarves","jackets"], "undetermined"],
    [["all","buses","vehicles"], ["no","vehicles","fruits"], ["some","buses","fruits"], "invalid"],
    [["no","circles","squares"], ["all","tiles","squares"], ["some","tiles","circles"], "invalid"],
    [["all","baskets","containers"], ["all","buckets","containers"], ["no","baskets","buckets"], "undetermined"],
    [["all","roses","plants"], ["no","plants","machines"], ["no","roses","machines"], "valid"],
    [["all","helmets","equipment"], ["all","gloves","equipment"], ["all","helmets","gloves"], "undetermined"],
    [["no","papers","liquids"], ["all","letters","papers"], ["some","letters","liquids"], "invalid"],
    [["all","keys","objects"], ["no","objects","planets"], ["some","keys","planets"], "invalid"],
  ],
  2: [
    [["all","apples","fruits"], ["some","fruits","redObjects"], ["some","apples","redObjects"], "undetermined"],
    [["some","blueObjects","squares"], ["no","squares","circles"], ["someNot","blueObjects","circles"], "valid"],
    [["some","lamps","metalObjects"], ["no","metalObjects","softObjects"], ["all","lamps","softObjects"], "invalid"],
    [["all","Nira","Pavo"], ["some","Nira","brightObjects"], ["some","Pavo","brightObjects"], "valid"],
    [["someNot","cups","glassObjects"], ["all","glassObjects","clearObjects"], ["someNot","cups","clearObjects"], "undetermined"],
    [["some","birds","swimmers"], ["no","swimmers","runners"], ["all","birds","runners"], "invalid"],
    [["all","Rilo","Sema"], ["no","Sema","Toku"], ["some","Rilo","Toku"], "invalid"],
    [["some","boxes","heavyObjects"], ["all","heavyObjects","largeObjects"], ["some","boxes","largeObjects"], "valid"],
    [["no","pens","brushes"], ["some","tools","pens"], ["someNot","tools","brushes"], "valid"],
    [["some","Mavi","Leko"], ["some","Leko","Tavi"], ["some","Mavi","Tavi"], "undetermined"],
    [["some","dogs","smallAnimals"], ["all","smallAnimals","quietAnimals"], ["some","dogs","quietAnimals"], "valid"],
    [["all","yellowObjects","brightObjects"], ["some","brightObjects","flowers"], ["some","yellowObjects","flowers"], "undetermined"],
    [["some","books","heavyObjects"], ["no","heavyObjects","lightObjects"], ["someNot","books","lightObjects"], "valid"],
    [["all","Vena","Roki"], ["some","Roki","Sali"], ["some","Vena","Sali"], "undetermined"],
    [["some","chairs","woodenObjects"], ["no","woodenObjects","metalObjects"], ["all","chairs","metalObjects"], "invalid"],
    [["some","Tero","Mavi"], ["all","Mavi","Luno"], ["some","Tero","Luno"], "valid"],
    [["some","cars","fastVehicles"], ["no","fastVehicles","slowVehicles"], ["some","cars","slowVehicles"], "invalid"],
    [["someNot","shirts","blueObjects"], ["all","blueObjects","colorfulObjects"], ["someNot","shirts","colorfulObjects"], "undetermined"],
    [["no","Kavi","Dero"], ["some","Pali","Kavi"], ["someNot","Pali","Dero"], "valid"],
    [["all","rabbits","animals"], ["some","animals","whiteObjects"], ["some","rabbits","whiteObjects"], "undetermined"],
    [["some","plates","roundObjects"], ["all","roundObjects","shapedObjects"], ["some","plates","shapedObjects"], "valid"],
    [["some","Nelo","Fari"], ["no","Fari","Beko"], ["all","Nelo","Beko"], "invalid"],
    [["all","spoons","utensils"], ["some","utensils","silverObjects"], ["some","spoons","silverObjects"], "undetermined"],
    [["some","trees","tallObjects"], ["no","tallObjects","shortObjects"], ["someNot","trees","shortObjects"], "valid"],
    [["someNot","Rami","Telo"], ["all","Telo","Savi"], ["someNot","Rami","Savi"], "undetermined"],
    [["some","pencils","writingTools"], ["no","writingTools","foods"], ["all","pencils","foods"], "invalid"],
    [["all","Lavi","Mero"], ["some","Lavi","Naki"], ["some","Mero","Naki"], "valid"],
    [["some","fruits","sweetObjects"], ["some","sweetObjects","yellowObjects"], ["some","fruits","yellowObjects"], "undetermined"],
    [["some","bags","leatherObjects"], ["no","leatherObjects","paperObjects"], ["some","bags","paperObjects"], "invalid"],
    [["no","Sori","Peka"], ["some","Luma","Sori"], ["someNot","Luma","Peka"], "valid"],
  ],
  3: [
    [["all","Luma","Tavi"], ["no","Tavi","Noro"], ["no","Luma","Noro"], "valid"],
    [["some","Luma","Tavi"], ["some","Tavi","Noro"], ["some","Luma","Noro"], "undetermined"],
    [["some","Reka","Sumi"], ["no","Sumi","Varo"], ["someNot","Reka","Varo"], "valid"],
    [["all","Pavi","Runo"], ["someNot","Runo","Keti"], ["someNot","Pavi","Keti"], "undetermined"],
    [["some","Deka","Miro"], ["all","Deka","Salo"], ["some","Salo","Miro"], "valid"],
    [["some","Nemi","Falo"], ["no","Falo","Gori"], ["all","Nemi","Gori"], "invalid"],
    [["some","Taro","Veki"], ["someNot","Taro","Veki"], ["all","Taro","Veki"], "invalid"],
    [["no","Kavo","Leri"], ["some","Leri","Mavi"], ["some","Mavi","Kavo"], "undetermined"],
    [["all","Zeni","Poro"], ["no","Zeni","Raku"], ["someNot","Poro","Raku"], "undetermined"],
    [["some","Bira","Ceno"], ["no","Ceno","Davi"], ["all","Bira","Davi"], "invalid"],
    [["some","Fera","Lomi"], ["no","Lomi","Tavi"], ["someNot","Fera","Tavi"], "valid"],
    [["all","Naro","Peki"], ["someNot","Peki","Sumi"], ["someNot","Naro","Sumi"], "undetermined"],
    [["some","Varo","Deki"], ["all","Varo","Meli"], ["some","Meli","Deki"], "valid"],
    [["some","Keri","Bano"], ["no","Bano","Rumi"], ["all","Keri","Rumi"], "invalid"],
    [["no","Telo","Mavi"], ["some","Mavi","Saro"], ["some","Saro","Telo"], "undetermined"],
    [["some","Pira","Noku"], ["someNot","Pira","Noku"], ["no","Pira","Noku"], "invalid"],
    [["all","Ravo","Seki"], ["no","Seki","Dumi"], ["no","Ravo","Dumi"], "valid"],
    [["all","Garo","Leni"], ["no","Garo","Pavi"], ["someNot","Leni","Pavi"], "undetermined"],
    [["some","Mero","Taki"], ["no","Taki","Velo"], ["some","Mero","Velo"], "undetermined"],
    [["some","Daro","Feni"], ["no","Feni","Kulo"], ["all","Daro","Kulo"], "invalid"],
    [["some","Savi","Reko"], ["all","Savi","Pano"], ["some","Pano","Reko"], "valid"],
    [["no","Laro","Vemi"], ["some","Teki","Laro"], ["someNot","Teki","Vemi"], "valid"],
    [["some","Beko","Nari"], ["some","Nari","Falo"], ["some","Beko","Falo"], "undetermined"],
    [["some","Zaro","Kemi"], ["no","Kemi","Ravo"], ["all","Zaro","Ravo"], "invalid"],
    [["all","Cavi","Dero"], ["no","Dero","Luki"], ["no","Cavi","Luki"], "valid"],
    [["some","Havi","Seno"], ["someNot","Havi","Seno"], ["all","Havi","Seno"], "invalid"],
    [["no","Peko","Tami"], ["some","Tami","Rilo"], ["all","Rilo","Peko"], "invalid"],
    [["all","Jaro","Veki"], ["some","Jaro","Mino"], ["some","Veki","Mino"], "valid"],
    [["no","Favi","Koro"], ["some","Koro","Beli"], ["someNot","Beli","Favi"], "valid"],
    [["all","Neki","Saro"], ["no","Neki","Tovi"], ["some","Saro","Tovi"], "undetermined"],
  ],
};

export function drawQuestions(level: TestLevel) {
  const pool = shuffle(bank[level]);
  const quotas = shuffle([4, 3, 3]);
  return shuffle(options.flatMap((answer, index) =>
    pool.filter(question => question[3] === answer).slice(0, quotas[index])
  ));
}
