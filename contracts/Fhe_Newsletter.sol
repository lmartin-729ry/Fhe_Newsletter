pragma solidity ^0.8.24;

import { FHE, euint32, externalEuint32 } from "@fhevm/solidity/lib/FHE.sol";
import { ZamaEthereumConfig } from "@fhevm/solidity/config/ZamaConfig.sol";

contract FheNewsletter is ZamaEthereumConfig {
    
    struct Newsletter {
        string title;                    
        euint32 encryptedContent;        
        uint256 publishDate;             
        uint256 price;                   
        string description;              
        address publisher;               
        uint256 timestamp;               
        bool isPublished;                
    }
    
    mapping(string => Newsletter) public newsletters;
    mapping(address => mapping(string => bool)) public subscriptions;
    
    string[] public newsletterIds;
    
    event NewsletterCreated(string indexed newsletterId, address indexed publisher);
    event SubscriptionAdded(string indexed newsletterId, address indexed subscriber);
    
    constructor() ZamaEthereumConfig() {
    }
    
    function createNewsletter(
        string calldata newsletterId,
        string calldata title,
        externalEuint32 encryptedContent,
        bytes calldata inputProof,
        uint256 publishDate,
        uint256 price,
        string calldata description
    ) external {
        require(bytes(newsletters[newsletterId].title).length == 0, "Newsletter already exists");
        
        require(FHE.isInitialized(FHE.fromExternal(encryptedContent, inputProof)), "Invalid encrypted content");
        
        newsletters[newsletterId] = Newsletter({
            title: title,
            encryptedContent: FHE.fromExternal(encryptedContent, inputProof),
            publishDate: publishDate,
            price: price,
            description: description,
            publisher: msg.sender,
            timestamp: block.timestamp,
            isPublished: true
        });
        
        FHE.allowThis(newsletters[newsletterId].encryptedContent);
        FHE.makePubliclyDecryptable(newsletters[newsletterId].encryptedContent);
        
        newsletterIds.push(newsletterId);
        
        emit NewsletterCreated(newsletterId, msg.sender);
    }
    
    function subscribeToNewsletter(string calldata newsletterId) external payable {
        require(bytes(newsletters[newsletterId].title).length > 0, "Newsletter does not exist");
        require(!subscriptions[msg.sender][newsletterId], "Already subscribed");
        require(msg.value >= newsletters[newsletterId].price, "Insufficient payment");
        
        subscriptions[msg.sender][newsletterId] = true;
        
        emit SubscriptionAdded(newsletterId, msg.sender);
    }
    
    function getNewsletterContent(string calldata newsletterId) external view returns (euint32) {
        require(bytes(newsletters[newsletterId].title).length > 0, "Newsletter does not exist");
        require(subscriptions[msg.sender][newsletterId], "Not subscribed");
        
        return newsletters[newsletterId].encryptedContent;
    }
    
    function getNewsletterDetails(string calldata newsletterId) external view returns (
        string memory title,
        uint256 publishDate,
        uint256 price,
        string memory description,
        address publisher,
        uint256 timestamp,
        bool isPublished
    ) {
        require(bytes(newsletters[newsletterId].title).length > 0, "Newsletter does not exist");
        Newsletter storage newsletter = newsletters[newsletterId];
        
        return (
            newsletter.title,
            newsletter.publishDate,
            newsletter.price,
            newsletter.description,
            newsletter.publisher,
            newsletter.timestamp,
            newsletter.isPublished
        );
    }
    
    function getAllNewsletterIds() external view returns (string[] memory) {
        return newsletterIds;
    }
    
    function isSubscribed(string calldata newsletterId, address subscriber) external view returns (bool) {
        return subscriptions[subscriber][newsletterId];
    }
    
    function isAvailable() public pure returns (bool) {
        return true;
    }
}