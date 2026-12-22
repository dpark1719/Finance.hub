import type {CreditCardDto} from "./card-offers";
type CardIdentity=Pick<CreditCardDto,"name"|"issuer"|"isBusinessCard">;
export type CardReferral={amount:string;cap?:string;url:string;note:string};
const CHASE="https://creditcards.chase.com/refer-a-friend";
const publicOffer=(amount:string,cap:string,note="Per eligible approved referral; referrer earns this reward. Confirm your personal offer."):CardReferral=>({amount,cap,url:CHASE,note});
const account=(url:string,note="Personalized amount; sign in to check eligibility and referral terms."):CardReferral=>({amount:"Account-specific",url,note});
export function referralForCard(card:CardIdentity):CardReferral|null{
 const {issuer,name,isBusinessCard}=card;
 if(issuer==="Chase"){
  if(name==="Freedom Flex"||name==="Freedom Unlimited")return publicOffer("$50","$500/year");
  if(name==="Freedom Rise")return publicOffer("$25","$250/year");
  if(name==="Sapphire Preferred"||name==="Sapphire Reserve")return publicOffer("15,000 points","100,000 points/year");
  if(/^Southwest (Plus|Premier|Priority|Performance Business|Premier Business)$/.test(name))return publicOffer("20,000 points","100,000 points/year");
  if(/^United (Business|Club|Club Business|Explorer|Gateway|Quest)$/.test(name))return publicOffer("10,000 miles","100,000 miles/year");
  if(/^Marriott Bonvoy (Bountiful|Bold|Boundless)$/.test(name))return publicOffer("40,000 points","200,000 points/year");
  if(/^Disney( Premier)?$/.test(name))return publicOffer("100 Disney Rewards Dollars","500/year");
  if(/^Ink Business (Cash|Preferred|Unlimited|Premier)$/.test(name))return publicOffer("40,000 points","200,000 points/year","Per eligible business approved; referrer earns this reward. Confirm your personal offer.");
  if(/^IHG (Premier|Traveler|Premier Business|One Rewards Premier Select)$/.test(name))return publicOffer("10,000 points","50,000 points/year");
  if(name==="World of Hyatt Business")return publicOffer("10,000 points","50,000 points/year","Per eligible business approved; referrer earns this reward.");
  if(name==="Amazon Prime"||name==="Amazon Visa")return publicOffer("$50 Amazon gift card","$500/year");
  return null;
 }
 if(issuer==="American Express"&&name!=="Rakuten")return account("https://www.americanexpress.com/us/customer-service/faq.refer-a-friend-eligibility.html");
 if(issuer==="Capital One"&&!isBusinessCard)return account("https://www.capitalone.com/credit-cards/refer-a-friend/");
 if(issuer==="Discover"&&name==="Discover It"&&!isBusinessCard)return account("https://www.discover.com/credit-cards/exclusives/sharediscover/","Both eligible parties may receive a statement credit. Amount and cap require sign-in; verify the current approval deadline and purchase requirement.");
 return null;
}
