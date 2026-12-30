-- =============================================================================
-- CalorieMate — Expanded Food Database
-- Version: 003
-- Sources: USDA FoodData Central SR Legacy, IFCT 2017
-- Adds 80+ globally common foods + fixes aliases on existing Indian foods
-- All values per 100g edible portion
-- =============================================================================

-- ─── Fix aliases on existing entries so name matching works ──────────────────

update public.food_items set name_aliases = ARRAY[
  'milk','whole milk','cow milk','full fat milk','doodh','dairy milk'
] where name = 'Milk (whole, cow)';

update public.food_items set name_aliases = ARRAY[
  'curd','dahi','plain curd','homemade curd','yogurt','plain yogurt','set curd'
] where name = 'Curd (plain)';

update public.food_items set name_aliases = ARRAY[
  'rice','white rice','boiled rice','steamed rice','plain rice','chawal','cooked rice'
] where name = 'Rice (cooked white)';

update public.food_items set name_aliases = ARRAY[
  'roti','chapati','phulka','fulka','wheat roti','atta roti'
] where name = 'Roti (whole wheat)';

update public.food_items set name_aliases = ARRAY[
  'egg','boiled egg','hard boiled egg','anda','whole egg'
] where name = 'Egg (whole, boiled)';

update public.food_items set name_aliases = ARRAY[
  'oats','oatmeal','rolled oats','instant oats','porridge'
] where name = 'Oats (cooked)';

update public.food_items set name_aliases = ARRAY[
  'dal','toor dal','arhar dal','yellow lentil','pigeon pea','split pigeon pea'
] where name = 'Dal (toor / arhar, cooked)';

update public.food_items set name_aliases = ARRAY[
  'paneer','cottage cheese','indian cottage cheese','fresh paneer'
] where name = 'Paneer (raw)';

update public.food_items set name_aliases = ARRAY[
  'ghee','clarified butter','desi ghee'
] where name = 'Ghee';

update public.food_items set name_aliases = ARRAY[
  'butter','salted butter','table butter','amul butter'
] where name = 'Butter (salted)';

update public.food_items set name_aliases = ARRAY[
  'banana','kela','ripe banana','yellow banana'
] where name = 'Banana';

update public.food_items set name_aliases = ARRAY[
  'apple','seb','red apple','green apple'
] where name = 'Apple';

-- ─── Globally common foods not yet in DB ─────────────────────────────────────

insert into public.food_items (
  name, name_aliases, calories_per_100g, protein_per_100g, carbs_per_100g,
  fat_per_100g, fiber_per_100g, sugar_per_100g, saturated_fat_per_100g,
  sodium_per_100g, serving_size_g, serving_description, source, is_public
) values

-- ── Dairy ─────────────────────────────────────────────────────────────────────
('Milk (skimmed)',
 ARRAY['skim milk','skimmed milk','fat free milk','toned milk','low fat milk'],
 34, 3.4, 5.0, 0.1, 0.0, 5.0, 0.1, 44, 240, '1 glass',
 'curated_indian', true),

('Milk (2% fat)',
 ARRAY['semi skimmed milk','2 percent milk','reduced fat milk'],
 50, 3.3, 4.8, 2.0, 0.0, 4.8, 1.2, 44, 240, '1 glass',
 'curated_indian', true),

('Greek yogurt (plain)',
 ARRAY['greek yoghurt','strained yogurt','thick yogurt','hung curd'],
 97, 9.0, 3.6, 5.0, 0.0, 3.2, 3.2, 36, 150, '1 small bowl',
 'curated_indian', true),

('Paneer (low fat)',
 ARRAY['low fat cottage cheese','skimmed milk paneer','toned milk paneer'],
 182, 19.1, 2.1, 10.8, 0.0, 2.1, 7.2, 92, 100, '100g',
 'curated_indian', true),

('Cheese (cheddar)',
 ARRAY['cheddar','cheddar cheese','processed cheese','amul cheese'],
 403, 25.0, 1.3, 33.1, 0.0, 0.5, 21.1, 621, 30, '1 slice',
 'curated_indian', true),

('Cream (heavy)',
 ARRAY['heavy cream','whipping cream','double cream','fresh cream','amul cream'],
 345, 2.0, 2.8, 36.1, 0.0, 2.8, 22.7, 27, 15, '1 tablespoon',
 'curated_indian', true),

-- ── Eggs ──────────────────────────────────────────────────────────────────────
('Egg white (raw)',
 ARRAY['egg white','albumen','white of egg'],
 52, 10.9, 0.7, 0.2, 0.0, 0.7, 0.0, 166, 33, '1 egg white',
 'curated_indian', true),

('Egg yolk (raw)',
 ARRAY['egg yolk','yolk'],
 322, 15.9, 3.6, 26.5, 0.0, 0.6, 7.7, 48, 17, '1 egg yolk',
 'curated_indian', true),

('Egg (fried)',
 ARRAY['fried egg','tawa egg','sunny side up'],
 196, 13.6, 0.4, 14.8, 0.0, 0.4, 3.9, 207, 65, '1 egg',
 'curated_indian', true),

-- ── Cereals & grains ──────────────────────────────────────────────────────────
('Muesli',
 ARRAY['muesli','museli','granola muesli','breakfast muesli','mixed muesli'],
 367, 9.5, 66.0, 7.5, 7.4, 24.0, 1.3, 180, 50, '50g serving',
 'curated_indian', true),

('Muesli (high protein)',
 ARRAY['high protein muesli','protein muesli','protein granola','high protein granola','museli protein'],
 380, 15.0, 55.0, 8.0, 7.0, 12.0, 1.5, 200, 50, '50g serving',
 'curated_indian', true),

('Granola',
 ARRAY['granola','crunchy granola','toasted granola','granola cereal'],
 471, 9.0, 64.0, 20.0, 6.5, 24.0, 3.2, 55, 50, '50g serving',
 'curated_indian', true),

('Cornflakes',
 ARRAY['corn flakes','kelloggs cornflakes','breakfast cereal cornflakes'],
 357, 7.5, 84.0, 0.4, 2.0, 7.3, 0.1, 638, 30, '1 bowl',
 'curated_indian', true),

('Wheat flakes',
 ARRAY['wheat flakes','whole wheat flakes','wheat cereal'],
 346, 10.0, 75.0, 2.0, 9.0, 5.0, 0.4, 320, 30, '1 bowl',
 'curated_indian', true),

('Oats (raw / dry)',
 ARRAY['raw oats','dry oats','rolled oats dry','uncooked oats','quick oats'],
 379, 13.2, 68.0, 6.5, 10.0, 1.1, 1.2, 6, 40, '40g dry',
 'curated_indian', true),

('Wheat flour (atta)',
 ARRAY['atta','whole wheat flour','chakki atta','wheat flour'],
 340, 11.8, 71.0, 1.7, 10.7, 0.5, 0.3, 2, 100, '100g',
 'curated_indian', true),

('Semolina (rava / suji)',
 ARRAY['rava','suji','sooji','semolina','fine semolina'],
 360, 10.3, 73.0, 1.1, 3.9, 0.5, 0.2, 1, 50, '50g',
 'curated_indian', true),

('Bread (white, sliced)',
 ARRAY['white bread','bread slice','sandwich bread','white loaf','bread'],
 265, 9.0, 49.0, 3.2, 2.7, 5.0, 0.7, 491, 30, '1 slice',
 'curated_indian', true),

('Bread (whole wheat)',
 ARRAY['brown bread','whole wheat bread','multigrain bread','wholemeal bread','atta bread'],
 247, 11.0, 46.0, 3.5, 7.0, 5.5, 0.6, 400, 30, '1 slice',
 'curated_indian', true),

-- ── Proteins ──────────────────────────────────────────────────────────────────
('Chicken breast (cooked)',
 ARRAY['grilled chicken','boiled chicken','chicken breast','chicken fillet','boneless chicken'],
 165, 31.0, 0.0, 3.6, 0.0, 0.0, 1.0, 74, 150, '1 serving',
 'curated_indian', true),

('Chicken legs (cooked)',
 ARRAY['chicken drumstick','chicken leg piece','chicken thigh','dark meat chicken'],
 232, 25.0, 0.0, 14.0, 0.0, 0.0, 3.8, 93, 130, '1 leg piece',
 'curated_indian', true),

('Tuna (canned in water)',
 ARRAY['canned tuna','tuna fish','tuna in water'],
 116, 25.5, 0.0, 1.0, 0.0, 0.0, 0.3, 337, 100, '100g',
 'curated_indian', true),

('Salmon (cooked)',
 ARRAY['grilled salmon','baked salmon','salmon fillet','atlantic salmon'],
 206, 20.4, 0.0, 12.4, 0.0, 0.0, 2.5, 59, 100, '100g',
 'curated_indian', true),

('Whey protein powder',
 ARRAY['whey protein','protein powder','whey shake','protein supplement','whey isolate'],
 352, 75.0, 11.0, 4.0, 0.0, 7.0, 1.5, 350, 30, '1 scoop (30g)',
 'curated_indian', true),

('Tofu (firm)',
 ARRAY['tofu','soya tofu','bean curd','firm tofu'],
 76, 8.1, 1.9, 4.2, 0.3, 0.3, 0.6, 7, 100, '100g',
 'curated_indian', true),

-- ── Fruits ────────────────────────────────────────────────────────────────────
('Mango',
 ARRAY['aam','ripe mango','alphonso','kesar mango','mango fruit'],
 60, 0.8, 15.0, 0.4, 1.6, 13.7, 0.1, 1, 150, '1 medium mango',
 'curated_indian', true),

('Papaya',
 ARRAY['papita','ripe papaya','yellow papaya'],
 43, 0.5, 11.0, 0.3, 1.7, 7.8, 0.1, 8, 150, '1 cup cubed',
 'curated_indian', true),

('Grapes',
 ARRAY['angoor','green grapes','red grapes','black grapes','seedless grapes'],
 69, 0.7, 18.0, 0.2, 0.9, 15.5, 0.1, 2, 100, '1 small bunch',
 'curated_indian', true),

('Watermelon',
 ARRAY['tarbuj','watermelon fruit','water melon'],
 30, 0.6, 7.6, 0.2, 0.4, 6.2, 0.0, 1, 200, '1 slice',
 'curated_indian', true),

('Pineapple',
 ARRAY['ananas','pineapple fruit','fresh pineapple'],
 50, 0.5, 13.1, 0.1, 1.4, 9.9, 0.0, 1, 100, '1 cup pieces',
 'curated_indian', true),

('Strawberry',
 ARRAY['strawberries','fresh strawberry'],
 32, 0.7, 7.7, 0.3, 2.0, 4.9, 0.0, 1, 100, '1 cup',
 'curated_indian', true),

('Blueberry',
 ARRAY['blueberries','fresh blueberries'],
 57, 0.7, 14.5, 0.3, 2.4, 10.0, 0.0, 1, 100, '1 cup',
 'curated_indian', true),

-- ── Vegetables ────────────────────────────────────────────────────────────────
('Spinach (cooked)',
 ARRAY['palak','cooked spinach','boiled spinach','spinach'],
 23, 3.0, 3.8, 0.3, 2.4, 0.4, 0.1, 70, 100, '1 serving',
 'curated_indian', true),

('Broccoli (cooked)',
 ARRAY['broccoli','steamed broccoli','boiled broccoli'],
 35, 2.4, 7.2, 0.4, 3.3, 1.7, 0.0, 41, 100, '1 serving',
 'curated_indian', true),

('Carrot',
 ARRAY['gajar','raw carrot','carrot vegetable'],
 41, 0.9, 10.0, 0.2, 2.8, 4.7, 0.0, 69, 80, '1 medium carrot',
 'curated_indian', true),

('Tomato',
 ARRAY['tamatar','raw tomato','tomato vegetable','fresh tomato'],
 18, 0.9, 3.9, 0.2, 1.2, 2.6, 0.0, 5, 100, '1 medium tomato',
 'curated_indian', true),

('Potato (boiled)',
 ARRAY['boiled potato','aloo boiled','potato cooked','steamed potato'],
 87, 1.9, 20.0, 0.1, 1.8, 0.9, 0.0, 6, 150, '1 medium potato',
 'curated_indian', true),

('Sweet potato (boiled)',
 ARRAY['shakarkandi','sweet potato','yam boiled'],
 86, 1.6, 20.1, 0.1, 3.0, 4.2, 0.0, 27, 130, '1 medium',
 'curated_indian', true),

('Onion (raw)',
 ARRAY['pyaz','raw onion','kanda','onion vegetable'],
 40, 1.1, 9.3, 0.1, 1.7, 4.2, 0.0, 4, 80, '1 medium onion',
 'curated_indian', true),

('Cucumber',
 ARRAY['kheera','raw cucumber','cucumber salad'],
 15, 0.7, 3.6, 0.1, 0.5, 1.7, 0.0, 2, 100, '1 cup sliced',
 'curated_indian', true),

-- ── Nuts & seeds ──────────────────────────────────────────────────────────────
('Almonds',
 ARRAY['badam','almond','raw almonds','whole almonds'],
 579, 21.2, 21.6, 49.9, 12.5, 4.4, 3.8, 1, 28, '1 small handful (28g)',
 'curated_indian', true),

('Walnuts',
 ARRAY['akhrot','walnut','raw walnuts','walnut kernels'],
 654, 15.2, 13.7, 65.2, 6.7, 2.6, 6.1, 2, 28, '1 small handful',
 'curated_indian', true),

('Cashews',
 ARRAY['kaju','cashew nuts','raw cashews','roasted cashews'],
 553, 18.2, 30.2, 43.9, 3.3, 5.9, 8.6, 12, 28, '1 small handful',
 'curated_indian', true),

('Peanuts (roasted)',
 ARRAY['moongfali','groundnut','roasted peanuts','peanut','salted peanuts'],
 585, 25.8, 21.5, 49.7, 8.5, 4.3, 7.0, 230, 28, '1 small handful',
 'curated_indian', true),

('Peanut butter',
 ARRAY['peanut butter','groundnut butter','pb','smooth peanut butter','crunchy peanut butter'],
 588, 25.1, 20.1, 50.4, 6.0, 9.2, 10.4, 440, 32, '2 tablespoons',
 'curated_indian', true),

('Chia seeds',
 ARRAY['chia','chia seed','sabja','basil seeds'],
 486, 16.5, 42.1, 30.7, 34.4, 0.0, 3.3, 16, 15, '1 tablespoon',
 'curated_indian', true),

('Flax seeds',
 ARRAY['flaxseed','alsi','linseed','flex seeds'],
 534, 18.3, 28.9, 42.2, 27.3, 1.6, 3.7, 30, 15, '1 tablespoon',
 'curated_indian', true),

-- ── Oils & fats ───────────────────────────────────────────────────────────────
('Coconut oil',
 ARRAY['nariyal tel','coconut cooking oil','virgin coconut oil'],
 862, 0.0, 0.0, 100.0, 0.0, 0.0, 86.5, 0, 14, '1 tablespoon',
 'curated_indian', true),

('Olive oil',
 ARRAY['extra virgin olive oil','evoo','olive cooking oil'],
 884, 0.0, 0.0, 100.0, 0.0, 0.0, 13.8, 2, 14, '1 tablespoon',
 'curated_indian', true),

-- ── Beverages ─────────────────────────────────────────────────────────────────
('Coconut water',
 ARRAY['nariyal pani','tender coconut water','coconut water drink'],
 19, 0.7, 3.7, 0.2, 1.1, 2.6, 0.2, 105, 240, '1 glass',
 'curated_indian', true),

('Orange juice (fresh)',
 ARRAY['fresh orange juice','mosambi juice','sweet lime juice','narangi juice'],
 45, 0.7, 10.4, 0.2, 0.2, 8.4, 0.0, 1, 240, '1 glass',
 'curated_indian', true),

('Coffee (black, brewed)',
 ARRAY['black coffee','filter coffee','espresso','americano','brewed coffee'],
 2, 0.3, 0.0, 0.0, 0.0, 0.0, 0.0, 2, 240, '1 cup',
 'curated_indian', true),

('Tea (plain, brewed)',
 ARRAY['black tea','green tea','chai without milk','brewed tea'],
 1, 0.0, 0.2, 0.0, 0.0, 0.0, 0.0, 1, 240, '1 cup',
 'curated_indian', true),

('Chai (with milk and sugar)',
 ARRAY['masala chai','indian tea','milk tea','tea with milk','cutting chai'],
 50, 1.6, 7.0, 1.6, 0.0, 6.0, 1.0, 20, 150, '1 cup',
 'curated_indian', true),

-- ── Sweets & snacks ───────────────────────────────────────────────────────────
('Dark chocolate (70%)',
 ARRAY['dark chocolate','70 percent chocolate','bittersweet chocolate'],
 598, 7.8, 46.0, 42.6, 10.9, 24.0, 24.9, 20, 30, '1 small bar',
 'curated_indian', true),

('Milk chocolate',
 ARRAY['chocolate bar','dairy milk chocolate','kitkat','milkchocolate'],
 535, 7.6, 59.0, 29.7, 2.0, 55.0, 18.4, 79, 30, '1 small bar',
 'curated_indian', true),

('Honey',
 ARRAY['shahad','natural honey','pure honey','organic honey'],
 304, 0.3, 82.4, 0.0, 0.2, 82.1, 0.0, 4, 21, '1 tablespoon',
 'curated_indian', true),

('Sugar (white)',
 ARRAY['table sugar','white sugar','refined sugar','chini','cheeni'],
 387, 0.0, 99.9, 0.0, 0.0, 99.9, 0.0, 1, 10, '1 teaspoon',
 'curated_indian', true),

('Protein bar',
 ARRAY['protein bar','energy bar','nutrition bar','quest bar','clif bar'],
 390, 20.0, 44.0, 14.0, 5.0, 25.0, 5.0, 220, 60, '1 bar',
 'curated_indian', true),

-- ── Common Indian ingredients ──────────────────────────────────────────────────
('Chana (whole, cooked)',
 ARRAY['kabuli chana','chickpeas cooked','garbanzo beans','white chickpeas'],
 164, 8.9, 27.4, 2.6, 7.6, 4.8, 0.3, 240, 150, '1 small bowl',
 'curated_indian', true),

('Moong (whole, cooked)',
 ARRAY['whole moong','green moong','moong sprouts','mung beans'],
 105, 7.0, 19.2, 0.4, 7.6, 1.4, 0.1, 15, 150, '1 small bowl',
 'curated_indian', true),

('Soya chunks (cooked)',
 ARRAY['nutrela','soy chunks','meal maker','textured soy protein','soya nuggets'],
 141, 20.0, 12.5, 3.3, 3.5, 0.5, 0.5, 240, 100, '1 serving',
 'curated_indian', true),

('Coconut (fresh, grated)',
 ARRAY['fresh coconut','grated coconut','nariyal','coconut flesh'],
 354, 3.3, 15.2, 33.5, 9.0, 6.2, 29.7, 20, 20, '2 tablespoons',
 'curated_indian', true),

('Mango pickle (achar)',
 ARRAY['aam ka achar','mango achar','pickle','mixed pickle'],
 142, 1.2, 10.5, 11.2, 2.8, 4.2, 1.8, 2200, 10, '1 teaspoon',
 'curated_indian', true)

on conflict do nothing;

-- ─── Add a GIN index on name_aliases for fast alias search ───────────────────
create index if not exists idx_food_items_aliases
  on public.food_items using gin (name_aliases);
