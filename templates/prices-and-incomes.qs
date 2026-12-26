{
  "_copyright": "Template of the Quopt Studio agent kit, 0BSD: use it for anything, no notice needed. The figures of CBS keep their own licence, CC BY 4.0.",
  "qs_model": "1.0",
  "id": "prices-and-incomes",
  "title": "Did house prices in the Netherlands grow faster than incomes?",
  "version": 1,
  "description": "The price index of existing homes next to the median disposable income of households, both set to 100 in 2011.",
  "data": {
    "prices": {
      "title": "House price index 2011-2025, CBS (85773NED)",
      "cbs": {
        "table": "85773NED",
        "filter": {
          "Perioden": [
            "2011JJ00",
            "2012JJ00",
            "2013JJ00",
            "2014JJ00",
            "2015JJ00",
            "2016JJ00",
            "2017JJ00",
            "2018JJ00",
            "2019JJ00",
            "2020JJ00",
            "2021JJ00",
            "2022JJ00",
            "2023JJ00",
            "2024JJ00",
            "2025JJ00"
          ]
        },
        "measures": [
          "M001505_2"
        ]
      },
      "source": "https://datasets.cbs.nl/odata/v1/CBS/85773NED/Observations?$filter=(Perioden%20eq%20'2011JJ00'%20or%20Perioden%20eq%20'2012JJ00'%20or%20Perioden%20eq%20'2013JJ00'%20or%20Perioden%20eq%20'2014JJ00'%20or%20Perioden%20eq%20'2015JJ00'%20or%20Perioden%20eq%20'2016JJ00'%20or%20Perioden%20eq%20'2017JJ00'%20or%20Perioden%20eq%20'2018JJ00'%20or%20Perioden%20eq%20'2019JJ00'%20or%20Perioden%20eq%20'2020JJ00'%20or%20Perioden%20eq%20'2021JJ00'%20or%20Perioden%20eq%20'2022JJ00'%20or%20Perioden%20eq%20'2023JJ00'%20or%20Perioden%20eq%20'2024JJ00'%20or%20Perioden%20eq%20'2025JJ00')%20and%20Measure%20eq%20'M001505_2'#cbs-odata",
      "read_only": true,
      "licence": "CC BY 4.0",
      "attribution": "Source: CBS",
      "description": "One row per year. Price index of existing owner-occupied homes, 2020 = 100. Final figures."
    },
    "incomes": {
      "title": "Median disposable income of households 2011-2025, CBS (83932NED)",
      "cbs": {
        "table": "83932NED",
        "filter": {
          "Inkomensbegrippen": [
            "A043966"
          ],
          "Inkomensklassen": [
            "T001226"
          ],
          "KenmerkenVanHuishoudens": [
            "1050010"
          ],
          "Perioden": [
            "2011JJ00",
            "2012JJ00",
            "2013JJ00",
            "2014JJ00",
            "2015JJ00",
            "2016JJ00",
            "2017JJ00",
            "2018JJ00",
            "2019JJ00",
            "2020JJ00",
            "2021JJ00",
            "2022JJ00",
            "2023JJ00",
            "2024JJ00",
            "2025JJ00"
          ]
        },
        "measures": [
          "M000935"
        ]
      },
      "source": "https://datasets.cbs.nl/odata/v1/CBS/83932NED/Observations?$filter=Inkomensbegrippen%20eq%20'A043966'%20and%20Inkomensklassen%20eq%20'T001226'%20and%20KenmerkenVanHuishoudens%20eq%20'1050010'%20and%20(Perioden%20eq%20'2011JJ00'%20or%20Perioden%20eq%20'2012JJ00'%20or%20Perioden%20eq%20'2013JJ00'%20or%20Perioden%20eq%20'2014JJ00'%20or%20Perioden%20eq%20'2015JJ00'%20or%20Perioden%20eq%20'2016JJ00'%20or%20Perioden%20eq%20'2017JJ00'%20or%20Perioden%20eq%20'2018JJ00'%20or%20Perioden%20eq%20'2019JJ00'%20or%20Perioden%20eq%20'2020JJ00'%20or%20Perioden%20eq%20'2021JJ00'%20or%20Perioden%20eq%20'2022JJ00'%20or%20Perioden%20eq%20'2023JJ00'%20or%20Perioden%20eq%20'2024JJ00'%20or%20Perioden%20eq%20'2025JJ00')%20and%20Measure%20eq%20'M000935'#cbs-odata",
      "read_only": true,
      "licence": "CC BY 4.0",
      "attribution": "Source: CBS",
      "description": "One row per year. Median disposable income of all private households, x 1,000 euro of that year. 2025 is provisional."
    }
  },
  "pipeline": {
    "schema_version": "1.0",
    "id": "prices-and-incomes",
    "title": "Did house prices in the Netherlands grow faster than incomes?",
    "steps": [
      {
        "id": "read_prices",
        "module": "io.csv_source",
        "version": "1.0.1",
        "title": "House prices",
        "params": {
          "data": "prices"
        }
      },
      {
        "id": "read_incomes",
        "module": "io.csv_source",
        "version": "1.0.1",
        "title": "Incomes",
        "params": {
          "data": "incomes"
        }
      },
      {
        "id": "price",
        "module": "data.select",
        "version": "1.0.0",
        "title": "House price per year",
        "inputs": {
          "data": "read_prices.data"
        },
        "params": {
          "others": "drop",
          "columns": [
            {
              "column": "Perioden_title",
              "rename": "year"
            },
            {
              "column": "Value",
              "rename": "price"
            }
          ]
        }
      },
      {
        "id": "income",
        "module": "data.select",
        "version": "1.0.0",
        "title": "Income per year",
        "inputs": {
          "data": "read_incomes.data"
        },
        "params": {
          "others": "drop",
          "columns": [
            {
              "column": "Perioden_title",
              "rename": "year"
            },
            {
              "column": "Value",
              "rename": "income"
            }
          ]
        }
      },
      {
        "id": "both",
        "module": "data.join",
        "version": "1.0.0",
        "title": "Joined on year",
        "inputs": {
          "left": "price.data",
          "right": "income.data"
        },
        "params": {
          "how": "inner",
          "on": [
            "year"
          ]
        }
      },
      {
        "id": "price_index",
        "module": "stats.index",
        "version": "1.0.0",
        "title": "House price, 2011 = 100",
        "inputs": {
          "data": "both.data"
        },
        "params": {
          "value": "price",
          "time": "year",
          "base": 2011
        }
      },
      {
        "id": "price_named",
        "module": "data.select",
        "version": "1.0.0",
        "title": "Its name",
        "inputs": {
          "data": "price_index.data"
        },
        "params": {
          "others": "drop",
          "columns": [
            {
              "column": "year"
            },
            {
              "column": "income"
            },
            {
              "column": "index",
              "rename": "price_index"
            }
          ]
        }
      },
      {
        "id": "income_index",
        "module": "stats.index",
        "version": "1.0.0",
        "title": "Income, 2011 = 100",
        "inputs": {
          "data": "price_named.data"
        },
        "params": {
          "value": "income",
          "time": "year",
          "base": 2011
        }
      },
      {
        "id": "income_named",
        "module": "data.select",
        "version": "1.0.0",
        "title": "Its name",
        "inputs": {
          "data": "income_index.data"
        },
        "params": {
          "others": "drop",
          "columns": [
            {
              "column": "year"
            },
            {
              "column": "price_index"
            },
            {
              "column": "index",
              "rename": "income_index"
            }
          ]
        }
      },
      {
        "id": "result",
        "module": "data.compute",
        "version": "1.0.0",
        "title": "Price against income",
        "inputs": {
          "data": "income_named.data"
        },
        "params": {
          "name": "price_to_income",
          "expr": "round(100 * price_index / income_index, 1)"
        }
      },
      {
        "id": "chart",
        "module": "viz.chart",
        "version": "1.0.0",
        "title": "Prices and incomes",
        "inputs": {
          "data": "result.data"
        },
        "params": {
          "x": "year",
          "primary": [
            "price_index",
            "income_index"
          ],
          "type": "lines",
          "title": "House prices and median household income, 2011 = 100",
          "names": [
            {
              "column": "price_index",
              "name": "house prices"
            },
            {
              "column": "income_index",
              "name": "median income"
            }
          ]
        }
      }
    ]
  },
  "notebook": {
    "cells": [],
    "view": {
      "open": true
    },
    "story": [
      {
        "type": "text",
        "text": "# Did house prices grow faster than incomes?\n\nYes. With 2011 as 100, house prices were at {{result.price_index | year = 2025 | decimals 0}} in 2025 and the median income of households at {{result.income_index | year = 2025 | decimals 0}}. Compared with incomes, a house cost **{{result.price_to_income | year = 2025 | decimals 0}}**, where it was 100 in 2011."
      },
      {
        "type": "chart",
        "step": "chart"
      },
      {
        "type": "text",
        "text": "## What to keep in mind\n\nThe start year matters: compared with incomes, prices first went down, to {{result.price_to_income | year = 2014 | decimals 0}} in 2014. Mortgage interest is not in these figures, so they do not say how affordable a house is. The income of 2025 is provisional."
      },
      {
        "type": "calculation"
      }
    ]
  }
}