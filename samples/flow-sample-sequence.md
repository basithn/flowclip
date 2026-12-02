# flowclip flow file: SEQUENCE layout (actors in columns, messages appear one by one)
# Header lines are "key: value". "actors:" lists 2-5 names, left to right.
# Each message is a heading:  ## From -> To: short label   (3-10 messages)
# "desc:" under a message adds one or two short lines of explanation.

title: Contactless Card Payment
accent: Flow
subtitle: What happens between the tap and APPROVED
layout: sequence
actors: Card, Terminal, Acquirer, Issuer
footer: The card is out of the field before the issuer even answers.
credit: Your Name
credit_note: Follow for more payments explainers

## Terminal -> Card: SELECT PPSE
desc: Asks which contactless payment apps the card has

## Card -> Terminal: List of AIDs
desc: Application IDs, such as Visa or Mastercard, with priorities

## Terminal -> Card: SELECT AID
desc: Picks the app both sides support

## Terminal -> Card: Transaction data
desc: Amount, currency and an unpredictable number

## Card -> Terminal: ARQC cryptogram
desc: Card signs the transaction data with its secret key

## Terminal -> Acquirer: Authorization request
desc: ISO 8583 message with the EMV data in field 55

## Acquirer -> Issuer: Forward via card network
desc: The scheme routes it to the bank that issued the card

## Issuer -> Acquirer: Approve + ARPC
desc: Issuer checks the cryptogram, account and funds

## Acquirer -> Terminal: Response code 00
desc: The terminal shows APPROVED
