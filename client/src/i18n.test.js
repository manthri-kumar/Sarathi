import i18n from "./i18n";

test("English, Telugu and Hindi have matching interface keys", () => {
  const resources=i18n.options.resources;
  const english=Object.keys(resources.en.translation).sort();
  for (const language of ["te","hi"]) {
    expect(Object.keys(resources[language].translation).sort()).toEqual(english);
    for (const key of english) expect(resources[language].translation[key].trim()).not.toBe("");
  }
});
