# Crop Recommendation System — Run Guide

Project credit: **Shivacharan Dhoni (`shivacharandhoni`)**

The React crop dashboard and floating chat run in the frontend. Crop recommendations and yield estimates are served by the Python model API. Disease scan uses the included Supabase Edge Function.



## About the predictions

The crop shortlist combines the supplied project's agronomic suitability scoring with Random Forest yield estimates for each crop. The yield forecast is a model estimate in tons per hectare. Results depend on the quality of farm inputs and should be reviewed with local agricultural guidance.

