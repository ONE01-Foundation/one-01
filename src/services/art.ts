/** Ready lists for the shared picture library: nine things of one field, one grid each. Names and scenes are in English, for the image model. */
export interface ArtPack { label: string; items: [concept: string, what: string][] }

export const PACKS: ArtPack[] = [
  { label: 'פיצה ופסטה', items: [
    ['pizza-mushroom', 'a whole mushroom pizza on a round wooden board'], ['pizza-olives', 'a whole pizza with green and black olives'], ['pizza-corn', 'a whole pizza with sweet corn'],
    ['pizza-family-tray', 'a large rectangular tray pizza with cheese'], ['pasta-tomato-sauce', 'a plate of penne in tomato sauce with basil'], ['pasta-rosa', 'a plate of penne in pink cream sauce'],
    ['calzone', 'a golden baked calzone cut open, melted cheese inside'], ['melawach', 'a round flaky melawach with grated tomato and a boiled egg'], ['dipping-sauces', 'three small bowls of dipping sauces, garlic, tomato and chili']] },
  { label: 'המבורגר ומזון מהיר', items: [
    ['burger-classic', 'a classic beef hamburger with lettuce, tomato and onion'], ['burger-double', 'a double patty hamburger'], ['burger-veggie', 'a veggie burger with a green patty and sprouts'],
    ['fries', 'a bowl of golden french fries'], ['onion-rings', 'a plate of crispy onion rings'], ['schnitzel-baguette', 'a schnitzel in a baguette with pickles and tomato'],
    ['hot-dog', 'a hot dog in a bun with mustard'], ['chicken-wings', 'a plate of glazed chicken wings'], ['coleslaw', 'a small bowl of coleslaw']] },
  { label: 'אוכל ישראלי', items: [
    ['falafel-pita', 'a pita filled with falafel, salad and tahini'], ['shawarma-pita', 'a pita filled with shawarma and salad'], ['hummus-plate', 'a plate of hummus with olive oil, chickpeas and paprika'],
    ['sabich-pita', 'a pita with fried eggplant, egg and tahini'], ['israeli-salad', 'a bowl of finely chopped cucumber and tomato salad'], ['laffa-wrap', 'a rolled laffa wrap cut in half'],
    ['kebab-skewers', 'grilled kebab skewers with grilled tomato and onion'], ['burekas', 'three golden sesame burekas'], ['tahini-bowl', 'a small bowl of tahini with parsley']] },
  { label: 'סושי ואסייתי', items: [
    ['sushi-roll-salmon', 'eight pieces of salmon sushi roll'], ['sushi-nigiri', 'four pieces of salmon nigiri'], ['sushi-combination', 'a mixed sushi plate'],
    ['poke-bowl', 'a poke bowl with rice, salmon, avocado and edamame'], ['noodles-wok', 'a bowl of stir fried noodles with vegetables'], ['ramen-bowl', 'a bowl of ramen with egg and scallions'],
    ['gyoza', 'six pan fried gyoza dumplings'], ['edamame', 'a bowl of salted edamame'], ['pad-thai', 'a plate of pad thai with lime and peanuts']] },
  { label: 'מאפייה ומתוקים', items: [
    ['challah-bread', 'a braided golden challah bread'], ['sourdough-loaf', 'a round sourdough loaf'], ['baguette-fresh', 'two fresh baguettes'],
    ['rugelach', 'a pile of chocolate rugelach'], ['chocolate-cake', 'a whole round chocolate cake'], ['birthday-cake-cream', 'a round cream birthday cake with strawberries'],
    ['cupcakes', 'three cupcakes with swirled frosting'], ['donut-jelly', 'two sugar dusted jelly donuts'], ['ice-cream-cup', 'a paper cup with three scoops of ice cream']] },
  { label: 'שתייה', items: [
    ['cola-can-unbranded', 'a plain unbranded dark red soda can with water drops'], ['cola-glass', 'a glass of cola with ice'], ['orange-juice', 'a glass of fresh orange juice'],
    ['sparkling-water', 'a glass of sparkling water with ice'], ['iced-coffee', 'a tall glass of iced coffee with milk'], ['tea-mint', 'a glass of mint tea'],
    ['beer-glass', 'a glass of cold lager beer'], ['wine-red-glass', 'a glass of red wine'], ['smoothie-berries', 'a glass of berry smoothie']] },
  { label: 'מספרה', items: [
    ['kids-haircut-tools', 'small scissors, a colorful comb and a small spray bottle on a towel'], ['razor-shave-set', 'a straight razor, a shaving brush and a bowl of foam'], ['hair-wash-bottles', 'two plain unlabeled shampoo bottles and a folded towel'],
    ['hair-dryer-brush', 'a hair dryer and a round brush'], ['hair-straightener', 'a hair straightener on a folded towel'], ['hair-treatment-mask', 'an open plain jar of hair mask with a wooden spatula'],
    ['beard-oil', 'a small plain dropper bottle of beard oil and a wooden comb'], ['hair-wax', 'an open plain tin of hair wax'], ['bride-hair-accessories', 'a pearl hair comb, hairpins and a small white flower']] },
  { label: 'ציפורניים ויופי', items: [
    ['manicure-tools', 'a nail file, a cuticle pusher and a bottle of clear nail polish on a towel'], ['gel-polish-red', 'a plain bottle of red gel nail polish with a brush'], ['gel-polish-nude', 'three plain bottles of nude nail polish'],
    ['pedicure-tools', 'a pumice stone, a foot file and a bowl of water with petals'], ['nail-extension-set', 'a set of nail tips, a brush and a small jar of gel'], ['eyebrow-tools', 'tweezers, a small brush and a thread spool'],
    ['lash-extension-set', 'a tray of eyelash extensions and fine tweezers'], ['makeup-brushes', 'a set of makeup brushes and an eyeshadow palette with no text'], ['wax-hair-removal', 'a pot of honey colored wax with a wooden spatula']] },
  { label: 'טיפולים וגוף', items: [
    ['massage-stones', 'smooth black massage stones, a candle and a rolled towel'], ['massage-oil', 'a plain bottle of massage oil and a small bowl on bamboo'], ['facial-treatment', 'a bowl of face mask, a brush and cotton pads'],
    ['pilates-equipment', 'a pilates ring, a small ball and a rolled mat'], ['yoga-mat', 'a rolled yoga mat and a cork block'], ['dumbbells', 'a pair of dumbbells and a water bottle with no label'],
    ['acupuncture-needles', 'thin acupuncture needles on a small white tray'], ['essential-oils', 'three small plain dropper bottles and lavender'], ['towels-candle', 'a stack of white towels and a lit candle']] },
  { label: 'בגדי נשים', items: [
    ['dress-summer', 'a folded light summer dress'], ['dress-evening-black', 'a black evening dress laid flat'], ['blouse-white', 'a white blouse laid flat'],
    ['jeans-women', 'a pair of blue jeans laid flat'], ['skirt-midi', 'a pleated midi skirt laid flat'], ['cardigan-knit', 'a folded knit cardigan'],
    ['handbag-leather', 'a brown leather handbag with no logo'], ['heels-nude', 'a pair of nude heels'], ['scarf-silk', 'a folded patterned silk scarf']] },
  { label: 'בגדי גברים וילדים', items: [
    ['tshirt-white', 'a folded plain white t-shirt'], ['shirt-button-blue', 'a folded light blue button shirt'], ['hoodie-grey', 'a folded grey hoodie with no print'],
    ['chinos-beige', 'a pair of folded beige chinos'], ['jacket-denim', 'a denim jacket laid flat'], ['sneakers-white', 'a pair of plain white sneakers'],
    ['belt-leather', 'a coiled brown leather belt'], ['baby-bodysuit', 'a folded soft baby bodysuit'], ['kids-tshirt', 'a small striped kids t-shirt laid flat']] },
  { label: 'פרחים ומתנות', items: [
    ['bouquet-roses', 'a bouquet of red roses in brown paper'], ['bouquet-mixed', 'a mixed seasonal bouquet'], ['bouquet-sunflowers', 'a bouquet of sunflowers'],
    ['orchid-pot', 'a white orchid in a plain pot'], ['succulents', 'three small succulents in pots'], ['gift-box', 'a wrapped gift box with a ribbon'],
    ['chocolate-box', 'an open box of assorted chocolates'], ['scented-candle', 'a plain glass scented candle'], ['balloons-bunch', 'a small bunch of pastel balloons']] },
  { label: 'תיקונים ובית', items: [
    ['phone-repair', 'a phone with a cracked screen and small screwdrivers'], ['plumbing-tools', 'a wrench, a pipe joint and sealing tape'], ['electric-tools', 'pliers, a screwdriver and a light switch'],
    ['ac-remote-filter', 'an air conditioner filter and a plain remote with no text'], ['paint-tools', 'a paint roller, a brush and a can of white paint'], ['cleaning-supplies', 'a bucket, a cloth and a plain spray bottle'],
    ['car-wash-sponge', 'a sponge, foam and a microfiber cloth'], ['car-oil-tire', 'a car tire and a plain oil bottle'], ['keys-lock', 'a door lock and a ring of keys']] },
  { label: 'באנרים', items: [
    ['banner-burger', 'a wide wooden table with burgers, fries and sauces'], ['banner-sushi', 'a wide dark slate with sushi rolls, ginger and soy sauce'], ['banner-bakery', 'a wide table full of fresh breads and pastries'],
    ['banner-falafel', 'a wide table with falafel, pitas, tahini and colorful salads'], ['banner-nail-salon', 'a wide clean table with nail polish bottles, towels and a small flower'], ['banner-spa', 'a wide calm scene of towels, stones, candles and eucalyptus'],
    ['banner-clothing', 'a wide scene of neatly folded clothes and a wooden hanger rail'], ['banner-flowers', 'a wide florist table covered with cut flowers and brown paper'], ['banner-fitness', 'a wide light studio floor with mats, weights and balls']] },
];
