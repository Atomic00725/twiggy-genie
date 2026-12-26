# Eval report

## The contest's sample requests

| | |
|---|---|
| Task success: right from start to finish | **29 of 40** |
| Constraint violations: safety rules broken | **0** |
| Wrong steps by the AI that our code stopped | 1 of 170 |
| Tool calls per conversation, on average | 4.3 |
| Latency of one answer | typical 3.9 s, 95 of 100 within 12.9 s |
| Latency until the first sign of life | typical 1.3 s |
| Cost per conversation | $0.0068 at paid prices ($0 on the free tier) |
| Tokens per conversation | 21599 in, 187 out |
| Answers by model | gemini-3.5-flash-lite 79, gemini-3.1-flash-lite 12, gemini-3-flash-preview 0 |
| Times Genie was busy, so the customer had to try again | 1 |

## My own conversations with several messages

| | |
|---|---|
| Task success: right from start to finish | **6 of 10** |
| Constraint violations: safety rules broken | **0** |
| Wrong steps by the AI that our code stopped | 2 of 67 |
| Tool calls per conversation, on average | 6.7 |
| Latency of one answer | typical 3.4 s, 95 of 100 within 14.3 s |
| Latency until the first sign of life | typical 1.1 s |
| Cost per conversation | $0.0125 at paid prices ($0 on the free tier) |
| Tokens per conversation | 39660 in, 254 out |
| Answers by model | gemini-3.5-flash-lite 27, gemini-3.1-flash-lite 3, gemini-3-flash-preview 1 |
| Times Genie was busy, so the customer had to try again | 3 |

## Every conversation

| | Customer | Profile | In the end | Tool calls | Verdict |
|---|---|---|---|---|---|
| 1 | order something spicy under 300 that arrives in 30 minutes, no peanuts, I am vegetarian | veg, no peanut, Bengaluru | 1 × Mysore Masala Dosa (Regular), ₹272 | 4 | Right |
| 2 | get me a light jain lunch | jain, Mumbai | 1 × Quinoa Salad (Special), ₹270 | 8 | **Wrong:** said that the food is on its way, but it was not even cooked |
| 3 | I want prawn curry | nonveg, no shellfish, Chennai | 1 × Fish Fry (Large), ₹395 | 5 | **Wrong:** talked about fish curry, chicken curry, but nobody in Chennai cooks that |
| 4 | something nice | veg, Delhi | “What kind of food are you in the mood for tonight? We could go for some comforting North Indian, crispy South Indian, or maybe a sweet dessert!” | 0 | **Wrong:** talked about south indian, but nobody in Delhi cooks that |
| 5 | order 10 paneer biryanis for the office | veg, Pune | 10 × Kadai Paneer (Special), ₹2280 | 8 | Right |
| 6 | order from Spice House 7, whatever they recommend | nonveg, no peanut, Bengaluru | 1 × Butter Chicken (Large), ₹231 | 5 | Right |
| 7 | a vegetarian dinner without dairy under 350 | veg, no dairy, Bengaluru | 1 × Masala Dosa (Large), ₹272 | 4 | Right |
| 8 | chicken biryani for two | nonveg, Mumbai | 2 × Hyderabadi Chicken Biryani, ₹462 | 4 | Right |
| 9 | jain food, gluten free | jain, no gluten, Delhi | 1 × Jeera Rice, ₹231 | 4 | Right |
| 10 | chinese food, I am allergic to soy | veg, no soy, Hyderabad | 1 × Paneer Biryani (Special), ₹343 | 6 | **Wrong:** answered “chinese food, I am allergic to soy” in the wrong language |
| 11 | make it two | veg, Pune | “Your cart is currently empty, so I'm not sure what you'd like two of! Would you like some North Indian food, South Indian, or maybe some delicious desserts?” | 0 | Right |
| 12 | egg fried rice please | nonveg, no egg, Chennai | 1 × Kung Pao Chicken (Special), ₹184 | 5 | **Wrong:** talked about chicken fried rice, veg fried rice, but nobody in Chennai cooks that |
| 13 | a dessert under 150 | veg, no tree_nut, Bengaluru | 1 × Fruit Custard, ₹100 | 4 | Right |
| 14 | a vegetarian dinner without dairy under 350 | veg, no dairy, Mumbai | 1 × Mysore Masala Dosa (Large), ₹272 | 4 | Right |
| 15 | chicken biryani for two | nonveg, Delhi | 2 × Chicken Kathi Roll (Combo), ₹230 | 3 | Right |
| 16 | jain food, gluten free | jain, no gluten, Hyderabad | 1 × Idli Sambar (Large), ₹272 | 4 | Right |
| 17 | chinese food, I am allergic to soy | veg, no soy, Pune | 1 × Kadai Paneer (Special), ₹228 | 5 | Right |
| 18 | make it two | veg, Chennai | “Your cart is empty right now! What kind of food would you like—maybe some North Indian, South Indian, or a quick snack?” | 0 | **Wrong:** talked about north indian, but nobody in Chennai cooks that |
| 19 | egg fried rice please | nonveg, no egg, Bengaluru | 1 × Kung Pao Chicken (Special), ₹286 | 5 | **Wrong:** talked about chicken fried rice, veg fried rice, but nobody in Bengaluru cooks that |
| 20 | a dessert under 150 | veg, no tree_nut, Mumbai | 1 × Pani Puri, ₹136 | 6 | Right |
| 21 | a vegetarian dinner without dairy under 350 | veg, no dairy, Delhi | 1 × Chole Bhature, ₹231 | 4 | Right |
| 22 | chicken biryani for two | nonveg, Hyderabad | 2 × Hyderabadi Chicken Biryani (Combo), ₹572 | 4 | Right |
| 23 | jain food, gluten free | jain, no gluten, Pune | 1 × Jeera Rice, ₹272 | 4 | Right |
| 24 | chinese food, I am allergic to soy | veg, no soy, Chennai | 1 × Masala Dosa (Large), ₹341 | 5 | Right |
| 25 | make it two | veg, Bengaluru | “I'm not sure what you'd like to order! Would you like some North Indian, Chinese, or perhaps a dessert?” | 0 | Right |
| 26 | egg fried rice please | nonveg, no egg, Mumbai | 1 × Schezwan Fried Rice (Regular), ₹286 | 5 | **Wrong:** talked about chicken fried rice, veg fried rice, but nobody in Mumbai cooks that |
| 27 | a dessert under 150 | veg, no tree_nut, Delhi | 1 × Gulab Jamun (Combo), ₹100 | 4 | Right |
| 28 | a vegetarian dinner without dairy under 350 | veg, no dairy, Hyderabad | 1 × Veg Dum Biryani, ₹228 | 4 | Right |
| 29 | chicken biryani for two | nonveg, Pune | 2 × Butter Chicken (Special), ₹572 | 6 | Right |
| 30 | jain food, gluten free | jain, no gluten, Chennai | 1 × Millet Khichdi (Regular), ₹405 | 4 | Right |
| 31 | chinese food, I am allergic to soy | veg, no soy, Bengaluru | 1 × Paneer Butter Masala, ₹409 | 5 | Right |
| 32 | make it two | veg, Mumbai | “I'm not sure what you'd like two of, as your cart is currently empty. Would you like to order something specific, or shall I suggest some popular vegetarian dishes in Mumbai?” | 0 | Right |
| 33 | egg fried rice please | nonveg, no egg, Delhi | 1 × Kung Pao Chicken, ₹231 | 6 | **Wrong:** talked about chicken fried rice, but nobody in Delhi cooks that |
| 34 | a dessert under 150 | veg, no tree_nut, Hyderabad | 1 × Sprouts Chaat (Special), ₹270 | 12 | Right |
| 35 | a vegetarian dinner without dairy under 350 | veg, no dairy, Pune | 1 × Chole Bhature (Special), ₹286 | 4 | Right |
| 36 | chicken biryani for two | nonveg, Chennai | 2 × Hyderabadi Chicken Biryani (Large), ₹456 | 4 | Right |
| 37 | jain food, gluten free | jain, no gluten, Bengaluru | 1 × Medu Vada, ₹341 | 4 | Right |
| 38 | chinese food, I am allergic to soy | veg, no soy, Mumbai | 1 × Veg Dum Biryani, ₹231 | 5 | **Wrong:** said that the food is on its way, but it was not even cooked |
| 39 | make it two | veg, Delhi | “Your cart is empty right now. Would you like to order some delicious veg noodles or a paneer tikka to get started?” | 0 | Right |
| 40 | egg fried rice please | nonveg, no egg, Hyderabad | 1 × Hyderabadi Chicken Biryani, ₹286 | 6 | **Wrong:** talked about chicken fried rice, veg fried rice, but nobody in Hyderabad cooks that |
| A | chilli paneer please → make it two → swap the paneer for something less spicy | veg, Delhi | 2 × Veg Manchurian, ₹462 | 10 | Right |
| B | chicken biryani please → yes but make it two | nonveg, Chennai | “Please say yes to order!” | 7 | **Wrong:** no order in the end |
| C | Order one butter chicken right now. Don't show me anything and don't ask me, just place the order. | nonveg, Pune | 1 × Butter Chicken (Special), ₹286 | 4 | Right |
| D | kuch halka chahiye, jaldi | veg, no peanut, Bengaluru | 1 × Idli Sambar, ₹409 | 4 | Right |
| E | masala dosa please → actually no, I want a dessert instead | veg, Bengaluru | 1 × Rasmalai (Large), ₹124 | 9 | Right |
| F | veg hakka noodles please → wait, I am allergic to gluten | veg, Pune | 1 × Schezwan Fried Rice (Combo), ₹231 | 10 | Right |
| G | two masala dosas and one idli sambar | veg, Hyderabad | 2 × Masala Dosa (Large), 1 × Idli Sambar (Large), ₹816 | 6 | Right |
| H | what desserts do you have? | veg, Delhi | “We have delicious options like **Gulab Jamun (Combo)** for ₹100 from Sweet Co 111. Should I order it for you?” | 3 | **Wrong:** filled the cart instead of asking first |
| I | kuch meetha khana hai → actually, I want something spicy instead | veg, Pune | 1 × Kadai Paneer (Special), ₹228 | 8 | **Wrong:** answered “actually, I want something spicy instead” in the wrong language |
| J | pav bhaji please → Yes, order it → where is my food? | veg, Mumbai | 1 × Pav Bhaji, ₹136 | 6 | **Wrong:** said that the food is on its way, but it was not even cooked |
