/* ==========================================================================
   Nutre. Na medida certa! — banco de alimentos (valores aproximados)
   --------------------------------------------------------------------------
   Valores por 100 g (ou 100 ml) baseados em tabelas de referência
   (TACO/IBGE e USDA), arredondados. Não são rótulos exatos de marca.

   Colunas:
   id | nome | categoria | aliases | kcal | proteína(g) | carboidrato(g) |
   gordura(g) | fibras(g) | cálcio(mg) | ferro(mg) | magnésio(mg) |
   potássio(mg) | sódio(mg) | zinco(mg) | vitamina C(mg) | vitamina A(mcg) |
   unidades caseiras ("chave=gramas, ...") | opções

   Opções: { liq: true } para líquidos (habilita ml e usa densidade),
           { d: 1,03 } densidade aproximada em g/ml,
           { du: 'colher_sopa' } unidade padrão quando não há unidade nem qtd.
   ========================================================================== */
(() => {
  'use strict';

  const ROWS = [
    // ---------------------------------------------------------------- Frutas
    ['banana_prata', 'Banana prata', 'Frutas', 'banana, bananas, banana prata, banana pratinha', 98, 1.3, 26, 0.1, 2.0, 3, 0.3, 26, 396, 1, 0.1, 9, 3, 'unidade=70, porcao=70, fatia=35'],
    ['banana_nanica', 'Banana nanica', 'Frutas', 'banana nanica, banana d agua, banana dagua, banana grande', 92, 1.4, 23.8, 0.1, 1.9, 3, 0.2, 24, 376, 1, 0.1, 6, 3, 'unidade=100, porcao=100'],
    ['maca', 'Maçã', 'Frutas', 'maca, macas, maca fuji, maca gala', 56, 0.3, 15.2, 0.2, 1.3, 4, 0.1, 4, 105, 1, 0.04, 4.2, 3, 'unidade=130, porcao=130, fatia=20'],
    ['laranja', 'Laranja', 'Frutas', 'laranja, laranjas, laranja pera, laranja lima', 51, 0.9, 12.9, 0.1, 1.8, 34, 0.1, 9, 163, 0, 0.06, 48, 5, 'unidade=130, porcao=130, gomo=12'],
    ['mamao', 'Mamão', 'Frutas', 'mamao, mamao papaia, mamao formosa, papaia', 40, 0.5, 10.4, 0.1, 1.7, 22, 0.2, 10, 222, 3, 0.07, 60, 55, 'fatia=100, porcao=100, colher_sopa=20'],
    ['melancia', 'Melancia', 'Frutas', 'melancia', 33, 0.6, 8.4, 0.1, 0.1, 8, 0.2, 9, 104, 1, 0.1, 6, 15, 'fatia=150, porcao=150'],
    ['melao', 'Melão', 'Frutas', 'melao, melao cantaloupe', 29, 0.7, 7.5, 0.1, 0.3, 6, 0.2, 7, 216, 11, 0.07, 22, 6, 'fatia=100, porcao=100'],
    ['morango', 'Morango', 'Frutas', 'morango, morangos', 30, 0.9, 6.8, 0.3, 1.7, 11, 0.3, 10, 184, 1, 0.1, 57, 1, 'unidade=15, xicara=150, porcao=100'],
    ['uva', 'Uva', 'Frutas', 'uva, uvas, uva itália, uva rubi', 53, 0.7, 13.6, 0.2, 0.9, 7, 0.2, 5, 166, 2, 0.05, 4, 2, 'unidade=8, cacho=150, porcao=100'],
    ['abacaxi', 'Abacaxi', 'Frutas', 'abacaxi, abacaxi perola', 48, 0.9, 12.3, 0.1, 1.0, 11, 0.3, 11, 113, 1, 0.1, 34, 2, 'fatia=75, porcao=100, rodela=50'],
    ['manga', 'Manga', 'Frutas', 'manga, manga palmer, manga tommy', 64, 0.4, 16.7, 0.2, 1.6, 21, 0.1, 8, 138, 1, 0.05, 16, 38, 'unidade=150, porcao=100'],
    ['pera', 'Pêra', 'Frutas', 'pera, peras, pera williams', 53, 0.3, 14, 0.1, 2.2, 7, 0.1, 5, 118, 1, 0.06, 4, 1, 'unidade=130, porcao=130'],
    ['abacate', 'Abacate', 'Frutas', 'abacate, abacates, avocado', 96, 1.2, 6, 8.4, 6.3, 8, 0.3, 15, 485, 3, 0.2, 8, 7, 'porcao=100, colher_sopa=15, fatia=40', { du: 'colher_sopa' }],
    ['kiwi', 'Kiwi', 'Frutas', 'kiwi, kiwis', 51, 0.8, 11.5, 0.6, 2.7, 25, 0.3, 12, 274, 3, 0.1, 70, 4, 'unidade=75, porcao=75'],
    ['goiaba', 'Goiaba', 'Frutas', 'goiaba, goiabas, goiaba vermelha', 54, 0.9, 12.4, 0.5, 6.2, 15, 0.2, 7, 198, 1, 0.1, 80, 25, 'unidade=150, porcao=100'],
    ['acai', 'Açaí (polpa)', 'Frutas', 'acai, polpa de acai, acai congelado', 58, 0.8, 6.2, 3.9, 2.6, 36, 0.4, 12, 124, 5, 0.3, 0.5, 3, 'porcao=100, colher_sopa=15, copo=200'],
    ['maracuja', 'Maracujá', 'Frutas', 'maracuja, maracujas, polpa de maracuja', 68, 0.8, 12.3, 2.0, 1.1, 5, 0.3, 15, 338, 2, 0.2, 20, 12, 'unidade=60, porcao=100, colher_sopa=20'],
    ['tangerina', 'Tangerina', 'Frutas', 'tangerina, mexerica, bergamota, ponkan', 45, 0.7, 11.5, 0.1, 1.5, 32, 0.1, 8, 148, 1, 0.05, 33, 5, 'unidade=100, porcao=100'],
    ['limao', 'Limão', 'Frutas', 'limao, limoes, limao tahiti', 26, 0.5, 6.5, 0.2, 2.0, 51, 0.2, 8, 128, 1, 0.06, 38, 1, 'unidade=50, porcao=50, colher_sopa=10'],

    // ------------------------------------------------------------- Proteínas
    ['ovo_cozido', 'Ovo de galinha cozido', 'Proteínas', 'ovo, ovos, ovo cozido, ovos cozidos, ovo de galinha', 146, 13.3, 0.6, 9.5, 0, 49, 1.5, 12, 139, 124, 1.1, 0, 140, 'unidade=50, porcao=100'],
    ['ovo_frito', 'Ovo frito', 'Proteínas', 'ovo frito, ovos fritos, ovo estrelado', 240, 13.7, 1.1, 20, 0, 60, 1.7, 12, 144, 160, 1.2, 0, 190, 'unidade=60, porcao=100'],
    ['ovo_mexido', 'Ovo mexido', 'Proteínas', 'ovo mexido, ovos mexidos, ovo revogado', 180, 12, 1.5, 14, 0, 55, 1.5, 12, 140, 150, 1.1, 0, 165, 'colher_sopa=30, porcao=100'],
    ['frango_grelhado', 'Peito de frango grelhado', 'Proteínas', 'frango, frango grelhado, peito de frango, file de frango, frango cozido', 165, 31.5, 0, 3.6, 0, 15, 1.0, 29, 256, 74, 1.0, 0, 10, 'porcao=100, file=120, colher_sopa=25'],
    ['coxa_frango', 'Coxa de frango assada', 'Proteínas', 'coxa de frango, sobrecoxa, coxa, sobrecoxa de frango', 210, 26, 0, 11, 0, 12, 1.0, 20, 220, 85, 2.0, 0, 15, 'unidade=120, porcao=100'],
    ['patinho', 'Carne bovina (patinho) grelhada', 'Proteínas', 'carne, carne bovina, patinho, carne magra, file bovino, bife, bifes, bife grelhado', 219, 35, 0, 8, 0, 12, 2.5, 24, 330, 55, 5.0, 0, 0, 'porcao=100, bife=130, colher_sopa=25'],
    ['carne_moida', 'Carne moída cozida', 'Proteínas', 'carne moida, carne moida cozida, patinho moido', 212, 27, 0, 11, 0, 18, 2.4, 22, 300, 68, 5.0, 0, 0, 'porcao=100, colher_sopa=25'],
    ['contrafile', 'Contrafilé grelhado', 'Proteínas', 'contrafile, contra file, bife de contrafile', 258, 32, 0, 14, 0, 10, 2.5, 25, 320, 55, 5.5, 0, 0, 'porcao=100, bife=150'],
    ['picanha', 'Picanha grelhada', 'Proteínas', 'picanha, picanha grelhada', 289, 26, 0, 20, 0, 10, 2.0, 22, 300, 60, 5.0, 0, 0, 'porcao=100, fatia=100'],
    ['alcatra', 'Alcatra grelhada', 'Proteínas', 'alcatra, alcatra grelhada, maminha', 240, 31, 0, 13, 0, 12, 2.4, 23, 320, 55, 5.0, 0, 0, 'porcao=100, bife=130'],
    ['lombo', 'Lombo de porco assado', 'Proteínas', 'lombo, lombo de porco, pernil, carne de porco', 210, 29, 0, 10, 0, 10, 1.0, 25, 350, 60, 2.0, 0, 4, 'porcao=100, fatia=80'],
    ['tilapia', 'Tilápia grelhada', 'Proteínas', 'tilapia, file de tilapia, peixe, peixe grelhado, merluza', 128, 26, 0, 2.4, 0, 15, 0.5, 30, 360, 50, 0.6, 0, 0, 'file=120, porcao=100'],
    ['salmao', 'Salmão grelhado', 'Proteínas', 'salmao, salmao grelhado, file de salmao', 208, 22, 0, 13, 0, 15, 0.5, 30, 380, 60, 0.5, 0, 20, 'porcao=100, file=130'],
    ['sardinha', 'Sardinha (em óleo)', 'Proteínas', 'sardinha, sardinhas, sardinha em oleo, sardinha em lata', 208, 25, 0, 11, 0, 382, 2.5, 40, 400, 400, 1.5, 0, 30, 'porcao=100, lata=125, unidade=25'],
    ['atum', 'Atum (em água)', 'Proteínas', 'atum, atum em agua, atum em lata, atum enlatado', 116, 26, 0, 1, 0, 12, 1.2, 30, 250, 250, 0.6, 0, 5, 'lata=120, porcao=100, colher_sopa=25'],
    ['camarao', 'Camarão cozido', 'Proteínas', 'camarao, camaroes, camarao cozido', 99, 21, 0.5, 1.0, 0, 70, 1.5, 35, 260, 200, 1.6, 0, 15, 'porcao=100, colher_sopa=25, unidade=10'],
    ['tofu', 'Tofu', 'Proteínas', 'tofu, queijo de soja', 76, 8, 2, 4.5, 0.5, 170, 2.0, 30, 120, 7, 0.8, 0, 0, 'porcao=100, fatia=50, cubo=15'],
    ['lentilha', 'Lentilha cozida', 'Proteínas', 'lentilha, lentilhas, lentilha cozida', 116, 9, 20, 0.4, 8, 19, 3.3, 36, 369, 2, 1.4, 1.5, 2, 'xicara=200, porcao=100, colher_sopa=25, concha=100'],
    ['feijao_carioca', 'Feijão carioca cozido', 'Proteínas', 'feijao, feijoes, feijao carioca, feijao cozido', 76, 4.8, 13.6, 0.5, 8.5, 27, 1.3, 42, 260, 3, 1.0, 0, 0, 'concha=100, colher_servir=80, xicara=170, porcao=100, colher_sopa=25'],
    ['feijao_preto', 'Feijão preto cozido', 'Proteínas', 'feijao preto, feijoes pretos', 77, 4.5, 14, 0.5, 8.4, 29, 1.5, 40, 270, 2, 1.1, 0, 0, 'concha=100, colher_servir=80, xicara=170, porcao=100'],
    ['grao_de_bico', 'Grão-de-bico cozido', 'Proteínas', 'grao de bico, grao-de-bico, graos de bico, grão de bico', 164, 8.9, 27.4, 2.6, 7.6, 49, 2.9, 48, 291, 7, 1.5, 1.3, 1, 'xicara=180, porcao=100, colher_sopa=25'],
    ['ervilha', 'Ervilha cozida', 'Proteínas', 'ervilha, ervilhas, ervilha cozida', 84, 5.4, 15, 0.4, 5.1, 25, 1.5, 33, 244, 3, 1.2, 16, 38, 'xicara=160, colher_sopa=20, porcao=100'],
    ['soja', 'Soja cozida', 'Proteínas', 'soja, soja cozida, grao de soja', 172, 18, 6, 9, 6, 102, 5.1, 86, 515, 1, 1.2, 1.7, 1, 'porcao=100, colher_sopa=25'],
    ['proteina_iso_soja', 'Proteína isolada de soja em pó', 'Proteínas', 'proteina isolada de soja em po, proteina isolada de soja, proteina de soja isolada, isolado proteico de soja, proteina isolada soja', 370, 90, 1.4, 1.8, 0.1, 200, 5, 40, 100, 800, 2.5, 0, 0, 'scoop=30, porcao=30, colher_sopa=10', { du: 'scoop' }],
    ['whey', 'Whey protein (pó)', 'Proteínas', 'whey, whey protein, proteina do soro, suplemento de proteina', 400, 80, 8, 6, 0, 400, 1, 40, 400, 200, 2, 0, 0, 'scoop=30, porcao=30, colher_sopa=12'],
    ['leite_po', 'Leite em pó integral', 'Laticínios', 'leite em po, leite em po integral, leite po, leite ninho', 496, 26, 38, 27, 0, 900, 0.5, 80, 1300, 370, 3.0, 8, 250, 'colher_sopa=12, colher_cha=4, xicara=120, porcao=25', { du: 'colher_sopa' }],
    ['leite_po_desnatado', 'Leite em pó desnatado', 'Laticínios', 'leite em po desnatado, leite em po magro', 359, 35, 52, 1, 0, 1250, 0.5, 110, 1700, 500, 4.0, 8, 5, 'colher_sopa=10, colher_cha=3, porcao=25', { du: 'colher_sopa' }],

    // -------------------------------------------------------------- Laticínios
    ['leite_integral', 'Leite integral', 'Laticínios', 'leite, leite integral, leite de vaca', 61, 3.2, 4.7, 3.3, 0, 113, 0.1, 10, 150, 43, 0.4, 1, 30, 'copo=250, xicara=240, colher_sopa=15, porcao=200', { liq: true, d: 1.03, du: 'copo' }],
    ['leite_desnatado', 'Leite desnatado', 'Laticínios', 'leite desnatado, leite magro, leite semidesnatado', 35, 3.4, 5.0, 0.2, 0, 123, 0.1, 11, 160, 50, 0.4, 1, 1, 'copo=250, xicara=240, porcao=200', { liq: true, d: 1.03, du: 'copo' }],
    ['iogurte_natural', 'Iogurte natural integral', 'Laticínios', 'iogurte, iogurte natural, iogurte integral', 61, 3.5, 4.7, 3.3, 0, 120, 0.1, 11, 160, 45, 0.4, 1, 30, 'pote=170, copo=200, colher_sopa=20, porcao=170'],
    ['iogurte_desnatado', 'Iogurte natural desnatado', 'Laticínios', 'iogurte desnatado, iogurte natural desnatado, iogurte light', 41, 4.1, 5.8, 0.2, 0, 143, 0.1, 12, 180, 55, 0.5, 1, 1, 'pote=170, copo=200, colher_sopa=20, porcao=170'],
    ['iogurte_grego', 'Iogurte grego natural', 'Laticínios', 'iogurte grego, grego, iogurte grego natural', 97, 9, 4, 5, 0, 100, 0.1, 10, 140, 40, 0.5, 0, 25, 'pote=100, colher_sopa=20, porcao=100'],
    ['queijo_minas', 'Queijo minas frescal', 'Laticínios', 'queijo minas, queijo fresco, queijo branco, minas frescal', 264, 17.4, 3.2, 20.2, 0, 579, 0.2, 15, 80, 400, 2.2, 0, 180, 'fatia=30, porcao=100'],
    ['queijo_mussarela', 'Queijo mussarela', 'Laticínios', 'queijo, queijos, queijo mussarela, mussarela, mucarela', 280, 22, 2.2, 20, 0, 505, 0.3, 25, 75, 600, 2.8, 0, 180, 'fatia=20, porcao=100, colher_sopa=25'],
    ['queijo_prato', 'Queijo prato', 'Laticínios', 'queijo prato, prato, queijo amarelo', 360, 25, 1.5, 28, 0, 700, 0.3, 28, 70, 580, 3.0, 0, 220, 'fatia=20, porcao=100'],
    ['requeijao', 'Requeijão cremoso', 'Laticínios', 'requeijao, requeijao cremoso, catupiry', 257, 9.6, 2.4, 23, 0, 120, 0.2, 8, 100, 500, 0.6, 0, 200, 'colher_sopa=20, porcao=50, fatia=20', { du: 'colher_sopa' }],
    ['ricota', 'Ricota', 'Laticínios', 'ricota, ricota fresca', 140, 12, 3, 9, 0, 207, 0.3, 14, 120, 110, 1.0, 0, 80, 'fatia=30, porcao=100, colher_sopa=25'],
    ['cottage', 'Queijo cottage', 'Laticínios', 'cottage, queijo cottage', 98, 11, 3.4, 4.3, 0, 83, 0.1, 8, 104, 364, 0.4, 0, 35, 'colher_sopa=25, porcao=100, pote=100'],
    ['manteiga', 'Manteiga', 'Gorduras', 'manteiga, manteiga com sal', 717, 0.9, 0.1, 81, 0, 24, 0.0, 2, 24, 11, 0.1, 0, 680, 'colher_sopa=12, colher_cha=4, fatia=8, porcao=10', { du: 'colher_sopa' }],
    ['margarina', 'Margarina', 'Gorduras', 'margarina, margarina vegetal', 700, 0.5, 0.5, 78, 0, 10, 0, 2, 20, 600, 0, 0, 750, 'colher_sopa=12, colher_cha=4, fatia=8, porcao=10', { du: 'colher_sopa' }],
    ['creme_leite', 'Creme de leite', 'Laticínios', 'creme de leite, creme de leite fresco', 300, 2.5, 3, 30, 0, 80, 0.1, 8, 100, 40, 0.3, 1, 300, 'colher_sopa=15, porcao=50, caixa=200', { du: 'colher_sopa' }],
    ['leite_condensado', 'Leite condensado', 'Doces e lanches', 'leite condensado', 321, 7.9, 54, 8, 0, 280, 0.2, 25, 370, 110, 1.0, 2, 60, 'colher_sopa=20, porcao=50, caixa=395', { du: 'colher_sopa' }],
    ['presunto', 'Presunto', 'Proteínas', 'presunto, presunto cozido', 128, 18, 1.5, 5, 0, 10, 0.9, 17, 280, 1000, 1.8, 0, 0, 'fatia=15, porcao=50'],
    ['peito_peru', 'Peito de peru', 'Proteínas', 'peito de peru, peru, blanquet de peru', 94, 18, 1, 2, 0, 10, 0.8, 20, 300, 800, 1.5, 0, 0, 'fatia=15, porcao=50'],
    ['bacon', 'Bacon', 'Proteínas', 'bacon, toucinho', 541, 37, 1.4, 42, 0, 11, 0.7, 13, 200, 1500, 1.2, 0, 0, 'fatia=15, porcao=50'],
    ['linguica', 'Linguiça', 'Proteínas', 'linguica, linguicas, linguica de porco', 300, 18, 2, 25, 0, 20, 1.5, 16, 250, 800, 2.0, 0, 0, 'unidade=80, porcao=100, gomo=40'],
    ['salsicha', 'Salsicha', 'Proteínas', 'salsicha, salsichas, hot dog', 257, 12, 2, 23, 0, 20, 1.2, 12, 180, 900, 1.5, 0, 0, 'unidade=50, porcao=100'],

    // -------------------------------------------------- Grãos e carboidratos
    ['arroz_branco', 'Arroz branco cozido', 'Grãos e carboidratos', 'arroz, arroz branco, arroz cozido, arroz tipo 1', 128, 2.5, 28.1, 0.2, 1.6, 4, 0.1, 12, 35, 1, 0.5, 0, 0, 'colher_sopa=25, colher_servir=60, xicara=160, porcao=100'],
    ['arroz_integral', 'Arroz integral cozido', 'Grãos e carboidratos', 'arroz integral, arroz integral cozido', 124, 2.6, 25.8, 1.0, 2.7, 5, 0.4, 44, 75, 2, 0.6, 0, 0, 'colher_sopa=25, colher_servir=60, xicara=160, porcao=100'],
    ['macarrao', 'Macarrão cozido', 'Grãos e carboidratos', 'macarrao, macarrao cozido, massa, spaghetti, espaguete', 158, 5.8, 30.9, 0.9, 1.8, 7, 0.5, 18, 44, 1, 0.5, 0, 0, 'xicara=140, colher_servir=60, porcao=100, garfada=40'],
    ['macarrao_instantaneo', 'Macarrão instantâneo', 'Grãos e carboidratos', 'macarrao instantaneo, miojo, lamem, la men', 448, 10, 60, 18, 2.5, 20, 1.5, 20, 150, 1100, 0.8, 0, 5, 'pacote=80, porcao=80'],
    ['pao_frances', 'Pão francês', 'Grãos e carboidratos', 'pao, paes, pao frances, pao de sal, paozinho', 300, 8, 58.6, 3.1, 2.3, 16, 1.0, 26, 120, 570, 0.7, 0, 0, 'unidade=50, porcao=100'],
    ['pao_forma', 'Pão de forma', 'Grãos e carboidratos', 'pao de forma, pao de sanduiche, pao branco, pao de miga', 265, 8.5, 49, 3.5, 2.5, 60, 1.2, 25, 130, 480, 0.7, 0, 0, 'fatia=25, porcao=50'],
    ['pao_integral', 'Pão integral', 'Grãos e carboidratos', 'pao integral, pao de forma integral, pao 100 integral', 253, 9.4, 49, 3.3, 6.9, 70, 1.8, 40, 200, 450, 1.3, 0, 0, 'fatia=25, porcao=50'],
    ['aveia', 'Aveia em flocos', 'Grãos e carboidratos', 'aveia, aveia em flocos, flocos de aveia, aveia integral', 394, 13.9, 66.6, 8.5, 9.1, 48, 4.4, 119, 336, 5, 2.6, 0, 0, 'colher_sopa=15, colher_servir=30, xicara=80, porcao=40'],
    ['granola', 'Granola', 'Grãos e carboidratos', 'granola, mix de cereais', 471, 10, 65, 20, 6, 60, 3.0, 80, 350, 50, 2.0, 0, 0, 'colher_sopa=15, xicara=90, porcao=40'],
    ['tapioca', 'Tapioca (goma)', 'Grãos e carboidratos', 'tapioca, goma de tapioca, beiju', 240, 0.2, 59, 0.1, 0.5, 10, 0.1, 2, 10, 5, 0.1, 0, 0, 'colher_sopa=20, porcao=100, unidade=80'],
    ['cuscuz', 'Cuscuz de milho cozido', 'Grãos e carboidratos', 'cuscuz, cuscuz de milho, cuscuzeiro', 113, 2.3, 24, 0.7, 1.5, 4, 0.3, 15, 60, 120, 0.4, 0, 5, 'porcao=100, colher_sopa=25, fatia=100'],
    ['milho_verde', 'Milho verde cozido', 'Grãos e carboidratos', 'milho, milho verde, milho cozido, espiga de milho', 98, 3.2, 21, 1.0, 2.3, 2, 0.5, 30, 220, 120, 0.6, 6, 10, 'espiga=120, colher_sopa=25, porcao=100, lata=170'],
    ['batata_inglesa', 'Batata inglesa cozida', 'Grãos e carboidratos', 'batata, batatas, batata inglesa, batata cozida, batata comum', 87, 2.0, 20, 0.1, 1.8, 5, 0.3, 15, 300, 4, 0.3, 8, 0, 'unidade=100, colher_sopa=25, porcao=100'],
    ['batata_doce', 'Batata-doce cozida', 'Grãos e carboidratos', 'batata doce, batata-doce, batata doce cozida', 86, 1.6, 20.1, 0.1, 3.0, 30, 0.5, 20, 340, 30, 0.3, 16, 190, 'unidade=130, colher_sopa=25, porcao=100'],
    ['mandioca', 'Mandioca cozida', 'Grãos e carboidratos', 'mandioca, macaxeira, aipim, mandioca cozida', 125, 1.0, 30, 0.3, 1.6, 19, 0.3, 25, 250, 2, 0.2, 15, 0, 'colher_sopa=25, porcao=100, pedaco=60'],
    ['inhame', 'Inhame cozido', 'Grãos e carboidratos', 'inhame, inhame cozido, cará', 118, 1.5, 28, 0.1, 1.5, 15, 0.5, 20, 450, 5, 0.3, 5, 0, 'porcao=100, colher_sopa=25'],
    ['abobora', 'Abóbora cabotiá cozida', 'Grãos e carboidratos', 'abobora, abobora cabotia, abobora japonesa, moranga', 40, 1.0, 9, 0.1, 1.5, 15, 0.3, 10, 250, 2, 0.2, 10, 200, 'colher_sopa=25, porcao=100, fatia=80'],
    ['farinha_mandioca', 'Farinha de mandioca', 'Grãos e carboidratos', 'farinha, farinha de mandioca, farinha de puba, farofa', 361, 1.6, 87.9, 0.3, 2.0, 40, 0.9, 25, 120, 5, 0.5, 0, 0, 'colher_sopa=12, porcao=30', { du: 'colher_sopa' }],
    ['farinha_trigo', 'Farinha de trigo', 'Grãos e carboidratos', 'farinha de trigo, farinha branca', 364, 10, 76, 1.0, 2.5, 15, 1.0, 20, 110, 2, 0.7, 0, 0, 'colher_sopa=10, xicara=120, porcao=30'],
    ['quinoa', 'Quinoa cozida', 'Grãos e carboidratos', 'quinoa, quinoa cozida, quinua', 120, 4.4, 21, 1.9, 2.8, 17, 1.5, 64, 172, 7, 1.1, 0, 0, 'colher_sopa=25, porcao=100'],
    ['chia', 'Chia', 'Grãos e carboidratos', 'chia, semente de chia, chia hidratada', 486, 16.5, 42, 31, 34, 631, 7.7, 335, 407, 16, 4.6, 1.6, 0, 'colher_sopa=12, colher_cha=4, porcao=20', { du: 'colher_sopa' }],
    ['linhaca', 'Linhaça', 'Grãos e carboidratos', 'linhaca, semente de linhaca, linhaca dourada', 495, 14, 43, 32, 33, 211, 4.0, 347, 869, 9, 4.3, 0.6, 0, 'colher_sopa=10, colher_cha=3, porcao=20', { du: 'colher_sopa' }],
    ['amendoim', 'Amendoim', 'Gorduras', 'amendoim, amendoins, amendoim torrado, amendoim cru', 567, 25.8, 16.1, 49.2, 8.5, 92, 4.6, 168, 705, 18, 3.3, 0, 0, 'colher_sopa=15, porcao=30, punhado=30'],
    ['castanha_caju', 'Castanha-de-caju', 'Gorduras', 'castanha de caju, castanhas de caju, caju', 553, 18.2, 30.2, 43.8, 3.7, 37, 6.7, 292, 660, 12, 5.8, 0.5, 0, 'unidade=2, colher_sopa=15, porcao=30, punhado=30'],
    ['castanha_para', 'Castanha-do-pará', 'Gorduras', 'castanha, castanhas, castanha do para, castanha-do-para', 656, 14.3, 12.3, 66.4, 7.5, 160, 2.4, 376, 659, 3, 4.1, 0.7, 0, 'unidade=5, porcao=30, punhado=30'],
    ['amendoa', 'Amêndoa', 'Gorduras', 'amendoa, amendoas, amendoa crua', 579, 21.2, 21.6, 49.9, 12.5, 269, 3.7, 270, 733, 1, 3.1, 0, 0, 'unidade=1.2, colher_sopa=15, porcao=30, punhado=30'],
    ['nozes', 'Nozes', 'Gorduras', 'noz, nozes, noz comum', 654, 15.2, 13.7, 65.2, 6.7, 98, 2.9, 158, 441, 2, 3.1, 1.3, 0, 'unidade=5, colher_sopa=15, porcao=30, punhado=30'],
    ['pasta_amendoim', 'Pasta de amendoim', 'Gorduras', 'pasta de amendoim, manteiga de amendoim, pasta integral de amendoim', 588, 25, 20, 50, 6, 43, 1.9, 168, 650, 400, 2.5, 0, 0, 'colher_sopa=15, colher_cha=5, porcao=30', { du: 'colher_sopa' }],
    ['coco_ralado', 'Coco ralado', 'Gorduras', 'coco, coco ralado, coco seco', 546, 5.6, 24, 55, 9, 10, 2.0, 50, 400, 20, 1.0, 2, 0, 'colher_sopa=10, porcao=30', { du: 'colher_sopa' }],
    ['acucar', 'Açúcar', 'Doces e lanches', 'acucar, acucar refinado, acucar cristal', 387, 0, 99.9, 0, 0, 1, 0, 0, 2, 1, 0, 0, 0, 'colher_sopa=12, colher_cha=4, xicara=180, porcao=10', { du: 'colher_cha' }],
    ['mel', 'Mel', 'Doces e lanches', 'mel, mel de abelha', 309, 0.4, 84, 0, 0.3, 5, 0.3, 2, 50, 4, 0.2, 0.5, 0, 'colher_sopa=20, colher_cha=7, porcao=20', { du: 'colher_sopa' }],
    ['achocolatado', 'Achocolatado em pó', 'Doces e lanches', 'achocolatado, achocolatado em po, nescau, toddy', 400, 5, 88, 3, 3, 30, 2.0, 30, 400, 100, 1.0, 0, 0, 'colher_sopa=10, colher_cha=3, porcao=20', { du: 'colher_sopa' }],
    ['chocolate_po_33', 'Chocolate em pó 33% cacau', 'Doces e lanches', 'chocolate em po com 33% de cacau, chocolate em po 33% cacau, chocolate em po 33 cacau, chocolate 33% cacau, chocolate em po', 380, 10.1, 67.4, 5.3, 11.2, 80, 3.0, 60, 500, 40, 2.0, 0, 0, 'colher_sopa=12, colher_cha=4, porcao=20', { du: 'colher_sopa' }],
    ['chocolate_ao_leite', 'Chocolate ao leite', 'Doces e lanches', 'chocolate, chocolate ao leite, barra de chocolate', 536, 7.3, 59, 30, 3, 200, 1.5, 60, 370, 80, 1.5, 0, 60, 'quadrado=10, barra=25, porcao=25'],
    ['chocolate_70', 'Chocolate 70%', 'Doces e lanches', 'chocolate 70, chocolate amargo, chocolate meio amargo', 580, 8, 46, 40, 10, 70, 11, 220, 700, 15, 3.0, 0, 0, 'quadrado=10, barra=25, porcao=25'],
    ['biscoito_recheado', 'Biscoito recheado', 'Doces e lanches', 'biscoito, biscoitos, bolacha, bolachas, biscoito recheado, bolacha recheada', 480, 5, 70, 20, 1.5, 30, 1.5, 30, 130, 350, 0.5, 0, 0, 'unidade=12, pacote=120, porcao=30'],
    ['biscoito_integral', 'Biscoito integral', 'Doces e lanches', 'biscoito integral, bolacha integral, cream cracker', 430, 8, 70, 13, 6, 40, 2.5, 60, 220, 400, 1.2, 0, 0, 'unidade=10, pacote=100, porcao=30'],
    ['pipoca', 'Pipoca (sem óleo)', 'Doces e lanches', 'pipoca, milho de pipoca estourado', 387, 12, 74, 4.5, 15, 7, 2.5, 130, 330, 5, 2.0, 0, 5, 'xicara=8, porcao=30, colher_sopa=3'],
    ['barra_proteina', 'Barrinha de proteína', 'Doces e lanches', 'barra de proteina, barrinha de proteina, barra proteica', 350, 30, 40, 9, 4, 200, 2, 60, 300, 250, 2, 0, 0, 'unidade=60, porcao=60'],
    ['barra_cereal', 'Barrinha de cereal', 'Doces e lanches', 'barra de cereal, barrinha de cereal, barra de cereais', 400, 6, 70, 10, 5, 60, 2, 60, 250, 200, 1, 0, 0, 'unidade=25, porcao=25'],
    ['pao_queijo', 'Pão de queijo', 'Doces e lanches', 'pao de queijo, paes de queijo, pao de queijo mineiro', 300, 7, 30, 17, 1, 150, 0.5, 15, 80, 450, 0.8, 0, 60, 'unidade=30, porcao=90'],
    ['pizza', 'Pizza de mussarela', 'Doces e lanches', 'pizza, pizza de mussarela, pizza de queijo', 270, 12, 30, 11, 2, 180, 1.5, 20, 200, 600, 1.5, 2, 80, 'fatia=100, porcao=100'],

    // --------------------------------------------------------------- Vegetais
    ['brocolis', 'Brócolis cozido', 'Vegetais', 'brocolis, brocolis cozido, brocolis no vapor', 25, 2.1, 4.4, 0.5, 3.4, 51, 0.5, 20, 240, 10, 0.4, 55, 50, 'colher_sopa=15, xicara=150, porcao=100'],
    ['couve', 'Couve refogada', 'Vegetais', 'couve, couve manteiga, couve refogada', 90, 2.5, 6, 6, 3.5, 180, 1.5, 30, 300, 200, 0.4, 60, 300, 'colher_sopa=20, porcao=100, folha=20'],
    ['espinafre', 'Espinafre cozido', 'Vegetais', 'espinafre, espinafre cozido', 23, 2.9, 3.6, 0.4, 2.2, 99, 2.7, 79, 558, 79, 0.8, 9.8, 520, 'colher_sopa=20, porcao=100'],
    ['alface', 'Alface', 'Vegetais', 'alface, alfaces, alface crespa, alface americana', 15, 1.4, 1.9, 0.2, 1.2, 18, 0.4, 11, 150, 10, 0.2, 4, 150, 'folha=15, porcao=50, prato=60'],
    ['tomate', 'Tomate', 'Vegetais', 'tomate, tomates, tomate cru', 21, 0.9, 4.5, 0.2, 1.2, 10, 0.3, 11, 237, 5, 0.2, 13, 50, 'unidade=120, fatia=20, porcao=100'],
    ['cenoura', 'Cenoura crua', 'Vegetais', 'cenoura, cenouras, cenoura ralada', 41, 0.9, 9.6, 0.2, 2.8, 33, 0.3, 12, 320, 69, 0.2, 6, 800, 'unidade=100, colher_sopa=15, porcao=100'],
    ['beterraba', 'Beterraba cozida', 'Vegetais', 'beterraba, beterraba cozida', 43, 1.7, 9.6, 0.2, 2.8, 16, 0.8, 23, 305, 77, 0.4, 5, 2, 'porcao=100, colher_sopa=20, fatia=20'],
    ['chuchu', 'Chuchu cozido', 'Vegetais', 'chuchu, chuchu cozido', 19, 0.8, 4.5, 0.1, 1.5, 15, 0.2, 10, 120, 2, 0.2, 8, 0, 'colher_sopa=20, porcao=100'],
    ['abobrinha', 'Abobrinha refogada', 'Vegetais', 'abobrinha, abobrinha refogada, abobrinha cozida', 40, 1.2, 5, 2.5, 1.6, 18, 0.4, 18, 260, 3, 0.3, 15, 15, 'colher_sopa=20, porcao=100, fatia=30'],
    ['berinjela', 'Berinjela cozida', 'Vegetais', 'berinjela, berinjela cozida, berinjela refogada', 35, 0.8, 7, 0.4, 2.8, 9, 0.3, 12, 200, 3, 0.2, 3, 3, 'colher_sopa=20, porcao=100, fatia=30'],
    ['pepino', 'Pepino', 'Vegetais', 'pepino, pepinos, pepino cru', 15, 0.7, 3.6, 0.1, 0.5, 16, 0.3, 13, 147, 2, 0.2, 3, 5, 'porcao=100, fatia=10, unidade=200'],
    ['cebola', 'Cebola', 'Vegetais', 'cebola, cebolas, cebola crua', 40, 1.1, 9.3, 0.1, 1.7, 23, 0.2, 10, 146, 4, 0.2, 7, 0, 'unidade=100, colher_sopa=15, porcao=50'],
    ['pimentao', 'Pimentão', 'Vegetais', 'pimentao, pimentoes, pimentao verde, pimentao vermelho', 26, 1, 6, 0.3, 2.1, 10, 0.4, 12, 211, 3, 0.2, 128, 30, 'unidade=120, porcao=100, colher_sopa=20'],
    ['repolho', 'Repolho', 'Vegetais', 'repolho, repolho cru, repolho verde', 25, 1.3, 5.8, 0.1, 2.5, 40, 0.5, 12, 170, 18, 0.2, 37, 5, 'porcao=100, colher_sopa=20, xicara=90'],
    ['couve_flor', 'Couve-flor cozida', 'Vegetais', 'couve flor, couve-flor, couve flor cozida', 23, 1.9, 4.5, 0.3, 2.2, 22, 0.4, 15, 300, 30, 0.3, 48, 5, 'porcao=100, colher_sopa=20'],
    ['rucula', 'Rúcula', 'Vegetais', 'rucula, rucula crua', 25, 2.6, 3.7, 0.7, 1.6, 160, 1.5, 47, 369, 27, 0.5, 15, 240, 'porcao=50, folha=8, prato=40'],
    ['vagem', 'Vagem cozida', 'Vegetais', 'vagem, vagens, vagem cozida', 31, 1.8, 7, 0.2, 3.4, 37, 1.0, 25, 210, 6, 0.4, 16, 35, 'colher_sopa=20, porcao=100'],
    ['quiabo', 'Quiabo cozido', 'Vegetais', 'quiabo, quiabos, quiabo cozido', 33, 1.9, 7.5, 0.2, 3.2, 82, 0.6, 57, 299, 7, 0.6, 23, 60, 'colher_sopa=20, porcao=100'],

    // --------------------------------------------------------------- Bebidas
    ['cafe_coado', 'Café coado', 'Bebidas', 'cafe, cafe coado, cafe preto, cafezinho', 4, 0.2, 0.6, 0, 0, 2, 0.1, 3, 50, 2, 0, 0, 0, 'xicara=120, copo=200, porcao=120', { liq: true, du: 'xicara' }],
    ['cafe_com_leite', 'Café com leite', 'Bebidas', 'cafe com leite, cafe com leite integral, cafezinho com leite, pingado, media', 33, 1.7, 2.5, 1.7, 0, 60, 0.1, 6, 80, 23, 0.2, 0.5, 16, 'xicara=160, copo=200, colher_sopa=15, porcao=200', { liq: true, d: 1.03, du: 'xicara' }],
    ['cafe_expresso', 'Café expresso', 'Bebidas', 'cafe expresso, expresso, espresso', 3, 0.1, 0.5, 0, 0, 2, 0, 3, 50, 3, 0, 0, 0, 'xicara=50, porcao=50', { liq: true, du: 'xicara' }],
    ['suco_laranja', 'Suco de laranja natural', 'Bebidas', 'suco de laranja, suco de laranja natural, laranjada', 45, 0.7, 10.4, 0.2, 0.2, 11, 0.1, 10, 200, 1, 0.05, 50, 5, 'copo=250, xicara=240, porcao=250', { liq: true, d: 1.04, du: 'copo' }],
    ['agua_coco', 'Água de coco', 'Bebidas', 'agua de coco', 19, 0.7, 3.7, 0.2, 0.1, 24, 0.1, 25, 250, 105, 0.1, 2.4, 0, 'copo=250, porcao=250, garrafa=300', { liq: true, du: 'copo' }],
    ['refrigerante', 'Refrigerante cola', 'Bebidas', 'refrigerante, refrigerante cola, coca, coca cola, guarana', 42, 0, 10.6, 0, 0, 4, 0.1, 1, 5, 15, 0, 0, 0, 'lata=350, copo=250, garrafa=500, porcao=350', { liq: true, du: 'lata' }],
    ['refrigerante_zero', 'Refrigerante zero', 'Bebidas', 'refrigerante zero, refri zero, coca zero, refrigerante diet', 0, 0, 0, 0, 0, 0, 0, 0, 0, 15, 0, 0, 0, 'lata=350, copo=250, garrafa=500, porcao=350', { liq: true, du: 'lata' }],
    ['cerveja', 'Cerveja pilsen', 'Bebidas', 'cerveja, cerveja pilsen, chopp', 41, 0.4, 3.3, 0, 0, 4, 0.1, 6, 35, 4, 0.1, 0, 0, 'lata=350, garrafa=600, copo=300, porcao=350', { liq: true, du: 'lata' }],
    ['suco_uva', 'Suco de uva integral', 'Bebidas', 'suco de uva, suco de uva integral', 58, 0.4, 14, 0.1, 0.2, 10, 0.4, 8, 140, 5, 0.1, 2, 0, 'copo=250, porcao=250', { liq: true, d: 1.05, du: 'copo' }],
    ['suco_limao', 'Suco de limão', 'Bebidas', 'suco de limao, limonada', 25, 0.4, 8, 0.1, 0.3, 8, 0.1, 5, 100, 1, 0.05, 30, 1, 'copo=250, colher_sopa=15, porcao=250', { liq: true, du: 'copo' }],

    // ----------------------------------------------------- Temperos e molhos
    ['azeite', 'Azeite de oliva', 'Gorduras', 'azeite, azeite de oliva, azeite extra virgem, oliva', 884, 0, 0, 100, 0, 1, 0.6, 0, 0, 0, 0, 0, 0, 'colher_sopa=13, colher_cha=4, porcao=13, fio=5', { liq: true, d: 0.92, du: 'colher_sopa' }],
    ['oleo_soja', 'Óleo de soja', 'Gorduras', 'oleo, oleo de soja, oleo vegetal', 884, 0, 0, 100, 0, 0, 0, 0, 0, 0, 0, 0, 0, 'colher_sopa=13, colher_cha=4, porcao=13', { liq: true, d: 0.92, du: 'colher_sopa' }],
    ['oleo_coco', 'Óleo de coco', 'Gorduras', 'oleo de coco', 862, 0, 0, 100, 0, 0, 0, 0, 0, 0, 0, 0, 0, 'colher_sopa=13, colher_cha=4, porcao=13', { du: 'colher_sopa' }],
    ['molho_tomate', 'Molho de tomate', 'Temperos e molhos', 'molho de tomate, molho, molho pronto, extrato de tomate', 38, 1.5, 8, 0.3, 1.5, 20, 1.0, 15, 350, 400, 0.2, 8, 30, 'colher_sopa=20, porcao=100, xicara=240'],
    ['maionese', 'Maionese', 'Temperos e molhos', 'maionese, mayo', 680, 1, 2, 74, 0, 10, 0.2, 2, 20, 600, 0.1, 0, 30, 'colher_sopa=15, colher_cha=5, porcao=15', { du: 'colher_sopa' }],
    ['ketchup', 'Ketchup', 'Temperos e molhos', 'ketchup, catchup', 110, 1.3, 26, 0.1, 0.3, 15, 0.3, 13, 380, 1100, 0.2, 4, 40, 'colher_sopa=15, colher_cha=5, porcao=15', { du: 'colher_sopa' }],
    ['mostarda', 'Mostarda', 'Temperos e molhos', 'mostarda, mostarda amarela', 66, 3.7, 6, 3.3, 2, 60, 1.5, 45, 150, 1100, 0.6, 0.5, 5, 'colher_sopa=15, colher_cha=5, porcao=15', { du: 'colher_sopa' }],
    ['shoyu', 'Molho de soja (shoyu)', 'Temperos e molhos', 'shoyu, molho de soja, molho shoyu', 53, 8, 4.9, 0.1, 0.8, 20, 1.5, 50, 200, 5600, 0.4, 0, 0, 'colher_sopa=15, colher_cha=5, porcao=15', { liq: true, du: 'colher_sopa' }],
    ['sal', 'Sal', 'Temperos e molhos', 'sal, sal refinado, sal marinho', 0, 0, 0, 0, 0, 20, 0.1, 1, 8, 38750, 0, 0, 0, 'pitada=0.5, colher_cha=5, porcao=1', { du: 'pitada' }]
  ];

  const FOODS = [];
  const byId = {};
  const aliasIndex = [];

  const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim();

  ROWS.forEach(r => {
    const [id, name, cat, aliasStr, kcal, p, c, f, fib, ca, fe, mg, k, na, zn, vc, va, unitStr, opts] = r;
    const units = {};
    String(unitStr || '').split(',').forEach(part => {
      const [u, g] = part.split('=').map(x => x.trim());
      if (u && g != null && Number.isFinite(Number(g))) units[u] = Number(g);
    });
    const aliases = String(aliasStr || '').split(',').map(norm).filter(a => a && !a.includes('?'));
    const food = {
      id, name, cat,
      aliases,
      per: { kcal, p, c, f, fib, ca, fe, mg, k, na, zn, vc, va },
      units,
      opts: opts || {}
    };
    FOODS.push(food);
    byId[id] = food;
    const all = new Set(aliases);
    all.add(norm(name));
    all.forEach(a => { if (a) aliasIndex.push({ alias: a, foodId: id }); });
  });

  // Remove aliases duplicados entre alimentos (mantém o primeiro) e ordena do
  // mais longo para o mais curto, para "arroz integral" vencer "arroz".
  const seen = new Set();
  const ALIASES = aliasIndex
    .filter(x => { if (seen.has(x.alias)) return false; seen.add(x.alias); return true; })
    .sort((a, b) => b.alias.length - a.alias.length);

  // Alimentos personalizados (buscados na internet ou criados pela pessoa)
  // entram em cima da base, sem alterar os alimentos de referência.
  const BASE_FOODS = FOODS.slice();
  const BASE_ALIASES = ALIASES.slice();
  const BASE_ALIAS_SET = new Set(BASE_ALIASES.map(x => x.alias));
  const PER_KEYS = ['kcal', 'p', 'c', 'f', 'fib', 'ca', 'fe', 'mg', 'k', 'na', 'zn', 'vc', 'va'];

  function setCustomFoods(list) {
    FOODS.length = 0;
    BASE_FOODS.forEach(f => FOODS.push(f));
    Object.keys(byId).forEach(k => { if (k.indexOf('cf_') === 0) delete byId[k]; });
    ALIASES.length = 0;
    BASE_ALIASES.forEach(x => ALIASES.push(x));
    const seenAlias = new Set(BASE_ALIAS_SET);
    const extraAliases = [];
    (Array.isArray(list) ? list : []).forEach(raw => {
      if (!raw || typeof raw !== 'object') return;
      const id = String(raw.id || '');
      if (!/^cf_[a-z0-9]+$/.test(id) || byId[id]) return;
      const name = String(raw.name || '').trim().slice(0, 90);
      if (!name) return;
      const per = {};
      PER_KEYS.forEach(key => {
        const v = Number(raw.per && raw.per[key]);
        per[key] = Number.isFinite(v) && v >= 0 ? Math.min(1000000, Math.round(v * 1000) / 1000) : 0;
      });
      if (!PER_KEYS.every(key => per[key] >= 0)) return;
      const units = {};
      Object.keys(raw.units && typeof raw.units === 'object' ? raw.units : {}).slice(0, 16).forEach(u => {
        if (!/^[a-z_]{2,20}$/.test(u)) return;
        const g = Number(raw.units[u]);
        if (Number.isFinite(g) && g > 0) units[u] = Math.min(100000, g);
      });
      const opts = {};
      const rawOpts = raw.opts && typeof raw.opts === 'object' ? raw.opts : {};
      if (rawOpts.liq) opts.liq = true;
      const d = Number(rawOpts.d);
      if (Number.isFinite(d) && d > 0 && d <= 3) opts.d = d;
      if (typeof rawOpts.du === 'string' && /^[a-z_]{2,20}$/.test(rawOpts.du)) opts.du = rawOpts.du;
      const aliases = [];
      const seenFood = new Set();
      (Array.isArray(raw.aliases) ? raw.aliases.concat([name]) : [name]).forEach(a => {
        const n = norm(a);
        if (!n || n.length > 100 || seenFood.has(n) || seenAlias.has(n)) return;
        seenFood.add(n);
        aliases.push(n);
        seenAlias.add(n);
        extraAliases.push({ alias: n, foodId: id });
      });
      const food = { id, name, cat: String(raw.cat || 'Meus alimentos').slice(0, 40), aliases, per, units, opts, custom: true };
      FOODS.push(food);
      byId[id] = food;
    });
    extraAliases.forEach(x => ALIASES.push(x));
    ALIASES.sort((a, b) => b.alias.length - a.alias.length);
  }

  setCustomFoods([]);

  window.NUTRE_DB = { FOODS, FOOD_MAP: byId, ALIASES, norm, setCustomFoods };
})();
