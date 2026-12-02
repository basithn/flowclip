# flowclip flow file: a LONG flow (12 steps) to try the split feature.
# Too many steps for one readable video, so split it: press S after the preview,
# or run: flowclip render flow-sample-long.md --split
# Each part becomes its own video with "PART 1/2", numbering that continues (07-12)
# and a "Continued in Part 2" footer. Count chips like "12 steps" are left out of the parts.
title: EMV Payment
accent: End to End
subtitle: From card insert to settlement, step by step.
layout: tree
chips: 12 steps | Contact EMV | APDU commands
footer: EMV turns a card tap into a cryptographically checked decision.
root: EMV transaction
tip_label: Key

## Card Activation [start]
children: Power supply, Clock signal
desc: The terminal powers the card, which returns communication details.
tip: ATR stands for Answer to Reset.

## Application Selection [start]
children: SELECT command, AID
desc: The terminal selects a payment application supported by the card.
tip: AID identifies the payment application.

## Processing Options [start]
children: PDOL data, GPO command
desc: The card returns its capabilities and record locations.
tip: AIP describes capabilities; AFL locates records.

## Read Application Data
children: READ RECORD, PAN
desc: The terminal reads application records identified by the AFL.
tip: AFL tells the terminal which records to read.

## Offline Authentication
children: SDA, DDA
desc: If supported, the terminal verifies card or data authenticity.
tip: CDA occurs during cryptogram generation.


## Cardholder Verification [start]
children: CVM list, Offline PIN
desc: The terminal selects and applies a cardholder verification method.
tip: Offline PIN is checked by the card using VERIFY.

## Risk and Action Analysis
children: Processing restrictions, Risk checks
desc: The terminal evaluates risks and decides which cryptogram to request.
tip: TVR records terminal verification results.

## First Cryptogram [start]
children: CDOL1 data, GENERATE AC
desc: The card evaluates transaction data and returns ARQC, TC or AAC.
tip: ARQC requests online authorisation.

## Online Authorisation [start]
children: Send ARQC, Issuer validation
desc: When online approval is needed, the issuer evaluates the request.
tip: The issuer validates the ARQC.

## Transaction Completion
children: Issuer authentication, CDOL2 data
desc: After online processing, the card returns a final TC or AAC.
tip: TC indicates approval; AAC indicates decline.
## Issuer Scripts
children: Script commands, PIN change
desc: The issuer can update card parameters after authorisation.
tip: Scripts run before or after the second GENERATE AC.

## Clearing and Settlement
children: Batch upload, Clearing
desc: The acquirer clears the transaction and funds move to the merchant.
tip: TC is kept as proof of the approved transaction.
