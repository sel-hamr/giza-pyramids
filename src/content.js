// All the words on the site live here. Change them freely; the layout adapts.
// Heights and slopes are today's values. Dates of the 4th dynasty are approximate.
export const content = {
  soundOnFirstClick: true, // the first click anywhere turns the sound on
  place: "// 29.9792 N 31.1342 E",
  name: ["The Pyramids", "of Giza, Egypt"],
  introTitle: "////// Introduction",
  intro: ["Three kings of one", "family built three", "pyramids in the", "desert. After 4,500", "years they are", "still standing."],
  scrollHint: ["Scroll down to", "discover."],
  soundLabel: "Sound:",

  // One entry for each glass pyramid, in this order: ship, Sphinx, king.
  pyramids: [
    {
      code: "KHUFU", name: "GREAT PYRAMID", title: "Khufu, the Great Pyramid", date: "C. 2600 BC", action: "CLICK TO EXPLORE", height: 138.5, slope: 51.8,
      body: [
        "This is the tomb of King Khufu. When it was new it stood 146.6 metres high, and it stayed the tallest structure made by people for more than 3,700 years.",
        "It holds about 2.3 million blocks of stone. The granite came from Aswan, more than 900 km to the south, and the white outer stone from Tura, by boat. A logbook found in 2013 still describes those trips.",
        "Inside the glass is Khufu's ship. It is made of cedar and is 43.4 metres long. It was found in 1954 in a sealed pit beside the pyramid, taken apart into 1,224 pieces.",
      ],
      links: [{ label: "[PYRAMID]", url: "https://en.wikipedia.org/wiki/Great_Pyramid_of_Giza" }, { label: "[SHIP]", url: "https://en.wikipedia.org/wiki/Khufu_ship" }],
      visit: { label: "egymonuments.gov.eg", url: "https://egymonuments.gov.eg/en/monuments/the-great-pyramid" },
    },
    {
      code: "KHAFRE", name: "SECOND PYRAMID", title: "Khafre, the second pyramid", date: "C. 2550 BC", action: "CLICK TO EXPLORE", height: 136.4, slope: 53.2,
      body: [
        "Khafre was Khufu's son. His pyramid looks like the tallest of the three, but it is not. It stands on rock that is 10 metres higher.",
        "The smooth stone near the top is what remains of the casing that once covered the whole pyramid.",
        "Inside the glass is the Great Sphinx, 73 metres long and 20 metres high, carved out of the bedrock. Many experts think Khafre had it made, but nobody is certain.",
      ],
      links: [{ label: "[PYRAMID]", url: "https://en.wikipedia.org/wiki/Pyramid_of_Khafre" }, { label: "[SPHINX]", url: "https://en.wikipedia.org/wiki/Great_Sphinx_of_Giza" }],
      visit: { label: "egymonuments.gov.eg", url: "https://egymonuments.gov.eg/en/monuments/the-great-sphinx" },
    },
    {
      code: "MENKAURE", name: "THIRD PYRAMID", title: "Menkaure, the third pyramid", date: "C. 2500 BC", action: "CLICK TO EXPLORE", height: 61, slope: 51.3,
      body: [
        "Menkaure was Khufu's grandson. His pyramid is the smallest of the three. Its lower part was covered in red granite from Aswan, and some of it is still in place.",
        "In 1196 the sultan Al-Aziz Uthman tried to pull the pyramids down and began with this one. After eight months his workers gave up. The deep cut they left in the north side can still be seen.",
        "Inside the glass is the king in the tall white crown of Upper Egypt, as in the statues found in his temple.",
      ],
      links: [{ label: "[PYRAMID]", url: "https://en.wikipedia.org/wiki/Pyramid_of_Menkaure" }, { label: "[KING]", url: "https://en.wikipedia.org/wiki/Menkaure" }],
      visit: { label: "egymonuments.gov.eg", url: "https://egymonuments.gov.eg/en/archaeological-sites/giza-plateau" },
    },
  ],

  // Where to read more, one for each figure: pharaoh, Sphinx, cat.
  links: [
    { label: "Grand Museum", url: "https://gem.eg/" },
    { label: "Giza Plateau", url: "https://egymonuments.gov.eg/en/archaeological-sites/giza-plateau" },
    { label: "UNESCO", url: "https://whc.unesco.org/en/list/86/" },
  ],
};
