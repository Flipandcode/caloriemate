-- =============================================================================
-- CalorieMate — Indian Food Database Seed
-- Version: 002
-- Sources: IFCT 2017 (Indian Food Composition Tables), NIN India,
--          USDA FoodData Central cross-referenced
-- All values per 100g edible portion
-- =============================================================================

insert into public.food_items (
  name, name_aliases, calories_per_100g, protein_per_100g, carbs_per_100g,
  fat_per_100g, fiber_per_100g, sugar_per_100g, saturated_fat_per_100g,
  sodium_per_100g, serving_size_g, serving_description,
  source, is_public
) values

-- ── Breads & rotis ────────────────────────────────────────────────────────────
('Roti (whole wheat)',
 ARRAY['chapati','phulka','fulka','wheat roti'],
 264, 8.5, 54.0, 3.7, 3.2, 0.5, 0.6, 190, 40, '1 medium roti',
 'curated_indian', true),

('Paratha (plain)',
 ARRAY['plain paratha','tawa paratha'],
 326, 7.9, 48.2, 11.8, 2.8, 0.4, 2.1, 310, 80, '1 medium paratha',
 'curated_indian', true),

('Paratha (aloo / potato stuffed)',
 ARRAY['aloo paratha','potato paratha','stuffed paratha'],
 213, 5.1, 32.4, 7.3, 2.6, 0.9, 1.4, 285, 120, '1 medium paratha',
 'curated_indian', true),

('Paratha (paneer stuffed)',
 ARRAY['paneer paratha','cottage cheese paratha'],
 242, 9.2, 29.8, 10.1, 2.4, 0.6, 3.8, 320, 120, '1 medium paratha',
 'curated_indian', true),

('Naan',
 ARRAY['tandoori naan','butter naan'],
 310, 9.0, 55.0, 6.3, 2.1, 3.2, 1.9, 420, 90, '1 naan',
 'curated_indian', true),

('Puri',
 ARRAY['poori','deep fried puri'],
 403, 7.8, 46.1, 20.4, 2.2, 0.3, 3.5, 210, 40, '1 medium puri',
 'curated_indian', true),

-- ── Rice dishes ───────────────────────────────────────────────────────────────
('Rice (cooked white)',
 ARRAY['steamed rice','boiled rice','plain rice','chawal'],
 130, 2.7, 28.2, 0.3, 0.4, 0.0, 0.1, 1, 180, '1 medium serving',
 'curated_indian', true),

('Rice (cooked brown)',
 ARRAY['brown rice cooked'],
 123, 2.6, 25.6, 0.9, 1.8, 0.0, 0.2, 2, 180, '1 medium serving',
 'curated_indian', true),

('Basmati rice (cooked)',
 ARRAY['basmati chawal','long grain rice'],
 121, 2.5, 26.3, 0.2, 0.3, 0.0, 0.1, 1, 180, '1 medium serving',
 'curated_indian', true),

('Khichdi',
 ARRAY['khichri','dal khichdi','rice lentil porridge'],
 110, 4.8, 18.9, 2.1, 1.6, 0.4, 0.5, 220, 200, '1 bowl',
 'curated_indian', true),

('Biryani (vegetable)',
 ARRAY['veg biryani','vegetarian biryani'],
 185, 4.2, 28.4, 6.3, 1.8, 2.1, 1.1, 480, 300, '1 plate',
 'curated_indian', true),

('Biryani (chicken)',
 ARRAY['chicken biryani','murgh biryani','hyderabadi biryani'],
 212, 14.3, 25.6, 5.8, 1.2, 1.8, 1.4, 520, 350, '1 plate',
 'curated_indian', true),

('Pulao (vegetable)',
 ARRAY['veg pulao','vegetable pulao','pilaf'],
 158, 3.8, 26.2, 4.5, 1.6, 1.2, 0.9, 380, 200, '1 serving',
 'curated_indian', true),

-- ── Lentils & legumes ─────────────────────────────────────────────────────────
('Dal (toor / arhar, cooked)',
 ARRAY['arhar dal','toor dal','yellow lentil dal','pigeon pea dal'],
 102, 6.8, 15.6, 1.8, 3.4, 0.8, 0.3, 310, 180, '1 bowl',
 'curated_indian', true),

('Dal (moong, cooked)',
 ARRAY['moong dal','mung lentil','green lentil dal','yellow moong'],
 91, 6.2, 13.9, 1.1, 3.0, 1.2, 0.2, 280, 180, '1 bowl',
 'curated_indian', true),

('Dal (masoor, cooked)',
 ARRAY['masoor dal','red lentil','lal masoor'],
 116, 9.0, 17.9, 0.4, 3.9, 1.8, 0.1, 290, 180, '1 bowl',
 'curated_indian', true),

('Dal (chana, cooked)',
 ARRAY['chana dal','split chickpea','bengal gram dal'],
 164, 8.9, 27.4, 2.6, 7.2, 4.7, 0.3, 240, 180, '1 bowl',
 'curated_indian', true),

('Dal makhani',
 ARRAY['dal makhni','black dal','maa ki dal'],
 128, 6.4, 13.8, 5.6, 4.1, 1.2, 2.4, 420, 180, '1 bowl',
 'curated_indian', true),

('Rajma (cooked)',
 ARRAY['rajma chawal','kidney bean curry','red kidney beans'],
 142, 8.7, 22.3, 2.1, 6.4, 0.8, 0.3, 390, 180, '1 bowl',
 'curated_indian', true),

('Chole (cooked)',
 ARRAY['chana masala','chickpea curry','kabuli chana'],
 164, 8.9, 24.6, 3.8, 6.2, 4.2, 0.5, 410, 180, '1 bowl',
 'curated_indian', true),

('Sambar',
 ARRAY['sambhar','lentil vegetable stew','south indian sambar'],
 42, 2.1, 6.8, 0.8, 2.2, 1.6, 0.1, 380, 150, '1 bowl',
 'curated_indian', true),

-- ── Paneer dishes ─────────────────────────────────────────────────────────────
('Paneer (raw)',
 ARRAY['cottage cheese','fresh paneer','indian cottage cheese'],
 265, 18.3, 1.2, 20.8, 0.0, 1.2, 13.0, 90, 100, '100g',
 'curated_indian', true),

('Paneer bhurji',
 ARRAY['scrambled paneer','paneer bhurjee','paneer scramble'],
 221, 14.2, 7.8, 15.6, 1.4, 3.2, 7.1, 480, 150, '1 serving',
 'curated_indian', true),

('Palak paneer',
 ARRAY['spinach paneer','saag paneer'],
 164, 9.8, 7.2, 11.4, 2.8, 2.1, 5.2, 390, 200, '1 bowl',
 'curated_indian', true),

('Paneer tikka',
 ARRAY['grilled paneer','paneer tikka kabab','tandoori paneer'],
 198, 14.6, 5.8, 13.2, 1.2, 2.8, 5.9, 420, 150, '1 serving (3 pieces)',
 'curated_indian', true),

('Shahi paneer',
 ARRAY['paneer in cream sauce','mughlai paneer'],
 248, 11.2, 9.4, 18.6, 1.1, 4.8, 9.2, 380, 200, '1 bowl',
 'curated_indian', true),

('Matar paneer',
 ARRAY['peas and paneer','paneer peas curry'],
 182, 10.1, 11.2, 11.4, 2.8, 2.4, 5.1, 360, 200, '1 bowl',
 'curated_indian', true),

-- ── Dosa & south Indian ───────────────────────────────────────────────────────
('Dosa (plain)',
 ARRAY['plain dosa','rice lentil crepe','sada dosa'],
 168, 4.0, 32.4, 2.8, 0.9, 0.4, 0.5, 240, 80, '1 medium dosa',
 'curated_indian', true),

('Masala dosa',
 ARRAY['masala dosai','potato filled dosa'],
 173, 4.2, 30.1, 4.4, 1.6, 0.8, 0.9, 310, 180, '1 masala dosa',
 'curated_indian', true),

('Idli',
 ARRAY['steamed idli','rice idli'],
 58, 2.2, 11.4, 0.4, 0.5, 0.1, 0.1, 180, 45, '1 idli',
 'curated_indian', true),

('Uttapam',
 ARRAY['uthappam','vegetable uttapam'],
 118, 3.8, 20.4, 2.6, 1.2, 1.4, 0.5, 290, 100, '1 small uttapam',
 'curated_indian', true),

('Coconut chutney',
 ARRAY['nariyal chutney','white chutney'],
 166, 1.6, 7.3, 14.9, 4.0, 2.8, 12.6, 290, 50, '2 tbsp',
 'curated_indian', true),

('Medu vada',
 ARRAY['urad dal vada','south indian vada'],
 196, 9.1, 25.8, 6.4, 1.8, 0.4, 1.0, 310, 60, '1 vada',
 'curated_indian', true),

-- ── Breakfast dishes ──────────────────────────────────────────────────────────
('Poha',
 ARRAY['flattened rice','beaten rice poha','kanda poha'],
 180, 3.6, 37.6, 2.1, 1.4, 1.8, 0.4, 290, 150, '1 serving',
 'curated_indian', true),

('Upma',
 ARRAY['rava upma','semolina upma','sooji upma'],
 162, 4.8, 28.3, 3.9, 1.6, 2.1, 0.7, 380, 150, '1 serving',
 'curated_indian', true),

('Pongal (ven)',
 ARRAY['khara pongal','ven pongal','savoury pongal'],
 142, 4.4, 24.6, 3.5, 1.8, 0.4, 0.8, 320, 200, '1 bowl',
 'curated_indian', true),

('Dhokla',
 ARRAY['besan dhokla','steamed chickpea cake','gujarati dhokla'],
 149, 7.0, 22.4, 3.9, 1.6, 4.2, 0.7, 440, 100, '2 pieces',
 'curated_indian', true),

-- ── Vegetable dishes (sabzi) ──────────────────────────────────────────────────
('Aloo sabzi (dry)',
 ARRAY['potato sabji','aloo ki sabzi','spiced potato'],
 142, 2.8, 22.6, 4.9, 2.4, 1.6, 0.7, 320, 150, '1 serving',
 'curated_indian', true),

('Gobi sabzi',
 ARRAY['cauliflower sabji','aloo gobi','cauliflower stir fry'],
 98, 3.1, 11.4, 4.6, 2.8, 2.4, 0.6, 310, 150, '1 serving',
 'curated_indian', true),

('Bhindi masala',
 ARRAY['okra sabji','ladyfinger stir fry','bhindi sabzi'],
 68, 2.1, 7.8, 3.4, 2.6, 2.2, 0.5, 290, 150, '1 serving',
 'curated_indian', true),

('Baingan bharta',
 ARRAY['roasted eggplant','smoked brinjal','baingan masala'],
 72, 2.4, 9.3, 3.2, 3.1, 4.6, 0.5, 340, 150, '1 serving',
 'curated_indian', true),

('Mixed vegetable curry',
 ARRAY['sabzi','mix veg','mixed veg curry'],
 88, 2.6, 10.8, 4.2, 2.8, 3.4, 0.6, 360, 180, '1 bowl',
 'curated_indian', true),

-- ── Chicken dishes ────────────────────────────────────────────────────────────
('Chicken curry',
 ARRAY['murgh curry','chicken gravy','desi chicken curry'],
 142, 15.8, 4.2, 7.2, 1.1, 2.4, 1.8, 480, 200, '1 bowl',
 'curated_indian', true),

('Butter chicken',
 ARRAY['murgh makhani','butter murgh','chicken makhani'],
 164, 14.2, 7.6, 8.9, 0.8, 4.8, 3.2, 490, 200, '1 bowl',
 'curated_indian', true),

('Chicken tikka masala',
 ARRAY['CTM','chicken tikka gravy'],
 148, 14.8, 5.9, 7.8, 0.9, 3.6, 2.4, 510, 200, '1 bowl',
 'curated_indian', true),

('Mutton curry',
 ARRAY['lamb curry','goat curry','mutton gravy'],
 192, 18.4, 3.8, 11.6, 0.6, 1.8, 3.9, 520, 200, '1 bowl',
 'curated_indian', true),

('Chicken tandoori',
 ARRAY['tandoori chicken','grilled chicken tandoori'],
 162, 25.1, 2.8, 5.6, 0.0, 1.2, 1.4, 580, 150, '1 leg piece',
 'curated_indian', true),

-- ── Dairy ─────────────────────────────────────────────────────────────────────
('Curd (plain)',
 ARRAY['dahi','yogurt','plain yogurt','homemade curd'],
 61, 3.1, 4.7, 3.4, 0.0, 4.7, 2.2, 46, 100, '1 small bowl',
 'curated_indian', true),

('Buttermilk (chaas)',
 ARRAY['chaas','diluted curd','spiced buttermilk','mattha'],
 23, 1.2, 2.8, 0.9, 0.0, 2.8, 0.6, 180, 200, '1 glass',
 'curated_indian', true),

('Lassi (sweet)',
 ARRAY['sweet lassi','punjabi lassi','mango lassi'],
 88, 3.2, 14.4, 2.1, 0.0, 14.4, 1.3, 42, 300, '1 glass',
 'curated_indian', true),

('Paneer (low fat)',
 ARRAY['low fat cottage cheese','skimmed milk paneer'],
 182, 19.1, 2.1, 10.8, 0.0, 2.1, 7.2, 92, 100, '100g',
 'curated_indian', true),

-- ── Snacks ────────────────────────────────────────────────────────────────────
('Samosa (veg)',
 ARRAY['vegetable samosa','aloo samosa','potato samosa'],
 262, 4.8, 32.6, 12.6, 2.4, 1.8, 2.8, 420, 80, '1 medium samosa',
 'curated_indian', true),

('Pakora (mixed veg)',
 ARRAY['bhajiya','vegetable pakoda','fritters'],
 278, 6.2, 28.4, 15.6, 2.8, 1.4, 2.1, 380, 100, '4 pieces',
 'curated_indian', true),

('Bhel puri',
 ARRAY['bhelpuri','mumbai bhel','street bhel'],
 198, 4.8, 36.2, 4.9, 2.4, 6.8, 0.8, 490, 150, '1 serving',
 'curated_indian', true),

('Pav bhaji',
 ARRAY['mumbai pav bhaji','bhaji with pav','pao bhaji'],
 192, 5.4, 28.4, 7.1, 3.8, 5.2, 2.8, 540, 300, '1 plate (2 pav + bhaji)',
 'curated_indian', true),

('Vada pav',
 ARRAY['batata vada pav','mumbai vada pav'],
 288, 6.8, 42.4, 10.2, 2.6, 3.4, 2.1, 490, 150, '1 vada pav',
 'curated_indian', true),

('Chaat (aloo tikki)',
 ARRAY['aloo tikki chaat','potato tikki','tikki chaat'],
 224, 5.2, 34.8, 7.8, 2.8, 4.2, 1.4, 580, 150, '2 pieces',
 'curated_indian', true),

-- ── Sweets ────────────────────────────────────────────────────────────────────
('Gulab jamun',
 ARRAY['gulab jamoon','fried milk dumplings in syrup'],
 387, 5.8, 73.2, 9.4, 0.4, 68.4, 4.6, 180, 50, '1 piece',
 'curated_indian', true),

('Jalebi',
 ARRAY['jalebi sweet','deep fried pretzel syrup'],
 358, 2.8, 65.4, 9.8, 0.4, 56.8, 3.2, 86, 50, '2 medium pieces',
 'curated_indian', true),

('Kheer',
 ARRAY['rice kheer','payasam','rice pudding'],
 141, 4.2, 23.4, 3.9, 0.3, 18.6, 2.4, 68, 150, '1 small bowl',
 'curated_indian', true),

('Halwa (sooji/rava)',
 ARRAY['suji halwa','semolina halwa','sheera'],
 284, 4.6, 42.1, 10.8, 0.9, 24.6, 4.8, 48, 100, '1 serving',
 'curated_indian', true),

-- ── Cooking fats & oils ───────────────────────────────────────────────────────
('Ghee',
 ARRAY['clarified butter','desi ghee','cow ghee'],
 900, 0.0, 0.0, 99.7, 0.0, 0.0, 61.9, 2, 10, '1 teaspoon',
 'curated_indian', true),

('Mustard oil',
 ARRAY['sarson ka tel','mustard cooking oil'],
 884, 0.0, 0.0, 100.0, 0.0, 0.0, 11.6, 0, 10, '1 teaspoon',
 'curated_indian', true),

('Refined oil (sunflower)',
 ARRAY['cooking oil','sunflower oil','vegetable oil'],
 884, 0.0, 0.0, 100.0, 0.0, 0.0, 10.4, 0, 10, '1 teaspoon',
 'curated_indian', true),

('Butter (salted)',
 ARRAY['amul butter','salted butter','table butter'],
 717, 0.9, 0.1, 81.1, 0.0, 0.1, 50.5, 576, 10, '1 teaspoon',
 'curated_indian', true),

-- ── Common non-Indian staples (frequently consumed in India) ──────────────────
('Egg (whole, boiled)',
 ARRAY['boiled egg','anda boiled','hard boiled egg'],
 155, 12.6, 1.1, 10.6, 0.0, 1.1, 2.8, 124, 55, '1 large egg',
 'curated_indian', true),

('Egg (scrambled)',
 ARRAY['anda bhurji','scrambled egg'],
 149, 10.1, 1.6, 11.2, 0.0, 1.6, 3.4, 148, 65, '1 serving (1 egg)',
 'curated_indian', true),

('Milk (whole, cow)',
 ARRAY['full fat milk','cow milk','doodh'],
 61, 3.2, 4.8, 3.3, 0.0, 4.8, 2.1, 43, 240, '1 glass',
 'curated_indian', true),

('Banana',
 ARRAY['kela','ripe banana'],
 89, 1.1, 22.8, 0.3, 2.6, 12.2, 0.1, 1, 120, '1 medium banana',
 'curated_indian', true),

('Apple',
 ARRAY['seb','red apple','green apple'],
 52, 0.3, 13.8, 0.2, 2.4, 10.4, 0.0, 1, 150, '1 medium apple',
 'curated_indian', true),

('Oats (cooked)',
 ARRAY['oatmeal','porridge','daliya oats'],
 71, 2.5, 12.0, 1.5, 1.7, 0.0, 0.3, 49, 240, '1 bowl',
 'curated_indian', true)

on conflict do nothing;
