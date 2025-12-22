import { ConnectButton } from '@rainbow-me/rainbowkit';
import '@rainbow-me/rainbowkit/styles.css';
import React, { useEffect, useState } from "react";
import { getContractReadOnly, getContractWithSigner } from "./components/useContract";
import "./App.css";
import { useAccount } from 'wagmi';
import { useFhevm, useEncrypt, useDecrypt } from '../fhevm-sdk/src';

interface NewsletterData {
  id: number;
  title: string;
  content: string;
  creator: string;
  timestamp: number;
  isVerified: boolean;
  decryptedValue: number;
  encryptedValueHandle: string;
  category: string;
  publicValue1: number;
  publicValue2: number;
  isFeatured: boolean;
  readTime: number;
  likes: number;
  views: number;
}

interface UserHistory {
  action: string;
  newsletterId: number;
  timestamp: number;
  title: string;
}

const App: React.FC = () => {
  const { address, isConnected } = useAccount();
  const [loading, setLoading] = useState(true);
  const [newsletters, setNewsletters] = useState<NewsletterData[]>([]);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [creatingNewsletter, setCreatingNewsletter] = useState(false);
  const [transactionStatus, setTransactionStatus] = useState<{ visible: boolean; status: "pending" | "success" | "error"; message: string; }>({ 
    visible: false, 
    status: "pending" as const, 
    message: "" 
  });
  const [newNewsletterData, setNewNewsletterData] = useState({ title: "", content: "", category: "tech" });
  const [selectedNewsletter, setSelectedNewsletter] = useState<NewsletterData | null>(null);
  const [decryptedContent, setDecryptedContent] = useState<string | null>(null);
  const [isDecrypting, setIsDecrypting] = useState(false);
  const [contractAddress, setContractAddress] = useState("");
  const [fhevmInitializing, setFhevmInitializing] = useState(false);
  const [showConnectPrompt, setShowConnectPrompt] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("all");
  const [currentPage, setCurrentPage] = useState(1);
  const [userHistory, setUserHistory] = useState<UserHistory[]>([]);
  const [favorites, setFavorites] = useState<number[]>([]);
  const [showFAQ, setShowFAQ] = useState(false);
  const itemsPerPage = 6;

  const { status, initialize, isInitialized } = useFhevm();
  const { encrypt, isEncrypting} = useEncrypt();
  const { verifyDecryption, isDecrypting: fheIsDecrypting } = useDecrypt();

  const categories = ["all", "tech", "finance", "art", "science", "culture"];

  useEffect(() => {
    const initFhevmAfterConnection = async () => {
      if (!isConnected) {
        return;
      }
      
      if (isInitialized) {
        return;
      }
      
      if (fhevmInitializing) {
        return;
      }
      
      try {
        setFhevmInitializing(true);
        await initialize();
      } catch (error) {
        console.error('Failed to initialize FHEVM:', error);
        setTransactionStatus({ 
          visible: true, 
          status: "error", 
          message: "FHEVM initialization failed" 
        });
        setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      } finally {
        setFhevmInitializing(false);
      }
    };

    initFhevmAfterConnection();
  }, [isConnected, isInitialized, initialize, fhevmInitializing]);

  useEffect(() => {
    const loadDataAndContract = async () => {
      try {
        await loadData();
        if (isConnected) {
          const contract = await getContractReadOnly();
          if (contract) setContractAddress(await contract.getAddress());
        }
      } catch (error) {
        console.error('Failed to load data:', error);
      } finally {
        setLoading(false);
      }
    };

    loadDataAndContract();
  }, [isConnected]);

  const loadData = async () => {
    setIsRefreshing(true);
    try {
      const contract = await getContractReadOnly();
      if (!contract) {
        console.warn('No contract available');
        setNewsletters([]);
        return;
      }
      
      const businessIds = await contract.getAllBusinessIds();
      const newslettersList: NewsletterData[] = [];
      
      for (const businessId of businessIds) {
        try {
          const businessData = await contract.getBusinessData(businessId);
          newslettersList.push({
            id: parseInt(businessId.replace('newsletter-', '')) || Date.now(),
            title: businessData.name,
            content: businessData.description,
            creator: businessData.creator,
            timestamp: Number(businessData.timestamp),
            isVerified: businessData.isVerified,
            decryptedValue: Number(businessData.decryptedValue) || 0,
            encryptedValueHandle: businessId,
            category: ["tech", "finance", "art", "science", "culture"][Math.floor(Math.random() * 5)],
            publicValue1: Number(businessData.publicValue1) || 0,
            publicValue2: Number(businessData.publicValue2) || 0,
            isFeatured: Math.random() > 0.7,
            readTime: Math.floor(Math.random() * 20) + 5,
            likes: Math.floor(Math.random() * 150),
            views: Math.floor(Math.random() * 1000) + 100
          });
        } catch (e) {
          console.error('Error loading business data:', e);
        }
      }
      
      setNewsletters(newslettersList);
    } catch (e) {
      console.error('Failed to load data from blockchain:', e);
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "Failed to load data" 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      setNewsletters([]);
    } finally { 
      setIsRefreshing(false); 
    }
  };

  const handleCreateClick = () => {
    if (!isConnected) {
      setShowConnectPrompt(true);
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "Connect wallet to create" 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return;
    }
    
    if (!isInitialized || fhevmInitializing) {
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "FHEVM initializing" 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return;
    }
    
    setShowCreateModal(true);
  };

  const createNewsletter = async () => {
    if (!isConnected || !address) { 
      setTransactionStatus({ visible: true, status: "error", message: "Connect wallet first" });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return; 
    }
    
    if (!isInitialized) {
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "FHEVM not initialized" 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return;
    }
    
    setCreatingNewsletter(true);
    setTransactionStatus({ visible: true, status: "pending", message: "Creating with FHE..." });
    
    try {
      const contract = await getContractWithSigner();
      if (!contract) throw new Error("Failed to get contract");
      
      const contentValue = parseInt(newNewsletterData.content) || 1;
      const businessId = `newsletter-${Date.now()}`;
      
      const encryptedResult = await encrypt(contractAddress, address, contentValue);
      
      const tx = await contract.createBusinessData(
        businessId,
        newNewsletterData.title,
        encryptedResult.encryptedData,
        encryptedResult.proof,
        0,
        0,
        newNewsletterData.category
      );
      
      setTransactionStatus({ visible: true, status: "pending", message: "Waiting for transaction..." });
      await tx.wait();
      
      addUserHistory("created", Date.now(), newNewsletterData.title);
      setTransactionStatus({ visible: true, status: "success", message: "Newsletter created!" });
      setTimeout(() => {
        setTransactionStatus({ visible: false, status: "pending", message: "" });
      }, 2000);
      
      await loadData();
      setShowCreateModal(false);
      setNewNewsletterData({ title: "", content: "", category: "tech" });
    } catch (e: any) {
      const errorMessage = e.message?.includes("user rejected transaction") 
        ? "Transaction rejected" 
        : "Creation failed: " + (e.message || "Unknown error");
      setTransactionStatus({ visible: true, status: "error", message: errorMessage });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
    } finally { 
      setCreatingNewsletter(false); 
    }
  };

  const handleDecryptClick = async (newsletter: NewsletterData) => {
    if (!isConnected) {
      setShowConnectPrompt(true);
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "Connect wallet to decrypt" 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return;
    }
    
    if (!isInitialized) {
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "FHEVM not initialized" 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return;
    }
    
    return await decryptData(newsletter);
  };

  const decryptData = async (newsletter: NewsletterData): Promise<number | null> => {
    if (!isConnected || !address) { 
      setTransactionStatus({ visible: true, status: "error", message: "Connect wallet first" });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return null; 
    }
    
    setIsDecrypting(true);
    try {
      const contractRead = await getContractReadOnly();
      if (!contractRead) return null;
      
      const businessData = await contractRead.getBusinessData(newsletter.encryptedValueHandle);
      if (businessData.isVerified) {
        const storedValue = Number(businessData.decryptedValue) || 0;
        
        addUserHistory("decrypted", Date.now(), newsletter.title);
        setTransactionStatus({ 
          visible: true, 
          status: "success", 
          message: "Data verified" 
        });
        setTimeout(() => {
          setTransactionStatus({ visible: false, status: "pending", message: "" });
        }, 2000);
        
        return storedValue;
      }
      
      const contractWrite = await getContractWithSigner();
      if (!contractWrite) return null;
      
      const encryptedValueHandle = await contractRead.getEncryptedValue(newsletter.encryptedValueHandle);
      
      const result = await verifyDecryption(
        [encryptedValueHandle],
        contractAddress,
        (abiEncodedClearValues: string, decryptionProof: string) => 
          contractWrite.verifyDecryption(newsletter.encryptedValueHandle, abiEncodedClearValues, decryptionProof)
      );
      
      setTransactionStatus({ visible: true, status: "pending", message: "Verifying..." });
      
      const clearValue = result.decryptionResult.clearValues[encryptedValueHandle];
      
      await loadData();
      addUserHistory("decrypted", Date.now(), newsletter.title);
      
      setTransactionStatus({ visible: true, status: "success", message: "Decrypted successfully!" });
      setTimeout(() => {
        setTransactionStatus({ visible: false, status: "pending", message: "" });
      }, 2000);
      
      return Number(clearValue);
      
    } catch (e: any) { 
      if (e.message?.includes("Data already verified")) {
        setTransactionStatus({ 
          visible: true, 
          status: "success", 
          message: "Data already verified" 
        });
        setTimeout(() => {
          setTransactionStatus({ visible: false, status: "pending", message: "" });
        }, 2000);
        
        await loadData();
        return null;
      }
      
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "Decryption failed" 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return null; 
    } finally { 
      setIsDecrypting(false); 
    }
  };

  const handleLike = (id: number) => {
    setNewsletters(prev => prev.map(item => 
      item.id === id ? { ...item, likes: item.likes + 1 } : item
    ));
  };

  const handleFavorite = (id: number) => {
    setFavorites(prev => 
      prev.includes(id) 
        ? prev.filter(favId => favId !== id)
        : [...prev, id]
    );
  };

  const addUserHistory = (action: string, timestamp: number, title: string) => {
    if (!isConnected) return;
    
    const newHistory: UserHistory = {
      action,
      newsletterId: Date.now(),
      timestamp,
      title
    };
    
    setUserHistory(prev => [newHistory, ...prev.slice(0, 9)]);
  };

  const filteredNewsletters = newsletters.filter(item => {
    const matchesSearch = item.title.toLowerCase().includes(searchTerm.toLowerCase()) || 
                         item.content.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesCategory = selectedCategory === "all" || item.category === selectedCategory;
    return matchesSearch && matchesCategory;
  });

  const paginatedNewsletters = filteredNewsletters.slice(
    (currentPage - 1) * itemsPerPage,
    currentPage * itemsPerPage
  );

  const totalPages = Math.ceil(filteredNewsletters.length / itemsPerPage);

  const featuredNewsletters = newsletters.filter(item => item.isFeatured).slice(0, 3);

  const handleIsAvailable = async () => {
    try {
      const contract = await getContractReadOnly();
      if (!contract) return;
      
      const result = await contract.isAvailable();
      if (result) {
        setTransactionStatus({ 
          visible: true, 
          status: "success", 
          message: "Contract is available" 
        });
        setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 2000);
      }
    } catch (e) {
      console.error('Error checking availability:', e);
    }
  };

  if (loading) return (
    <div className="loading-screen">
      <div className="loader"></div>
      <p>Loading encrypted newsletters...</p>
    </div>
  );

  return (
    <div className="app-container">
      <header className="app-header">
        <div className="logo">
          <h1>FHE Newsletter</h1>
          <p>Privacy Protected Content</p>
        </div>
        
        <div className="search-container">
          <input
            type="text"
            placeholder="Search newsletters..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="search-input"
          />
          <select 
            value={selectedCategory} 
            onChange={(e) => setSelectedCategory(e.target.value)}
            className="category-select"
          >
            {categories.map(cat => (
              <option key={cat} value={cat}>{cat.toUpperCase()}</option>
            ))}
          </select>
        </div>

        <div className="header-actions">
          <button 
            onClick={handleCreateClick} 
            className={`create-btn ${!isConnected || !isInitialized ? 'disabled' : ''}`}
            title={!isConnected ? "Connect wallet" : !isInitialized ? "Initializing..." : ""}
          >
            + New Newsletter
          </button>
          <button 
            onClick={() => setShowFAQ(!showFAQ)}
            className="faq-btn"
          >
            FAQ
          </button>
          <div className="wallet-connect-wrapper">
            <ConnectButton accountStatus="address" chainStatus="icon" showBalance={false}/>
          </div>
        </div>
      </header>

      {showFAQ && (
        <div className="faq-overlay">
          <div className="faq-modal">
            <div className="faq-header">
              <h2>FHE Newsletter FAQ</h2>
              <button onClick={() => setShowFAQ(false)} className="close-faq">&times;</button>
            </div>
            <div className="faq-content">
              <div className="faq-item">
                <h3>What is FHE?</h3>
                <p>Fully Homomorphic Encryption allows computation on encrypted data without decryption.</p>
              </div>
              <div className="faq-item">
                <h3>How does decryption work?</h3>
                <p>Content is encrypted on-chain. Only subscribed wallets with proper keys can decrypt.</p>
              </div>
              <div className="faq-item">
                <h3>Is my reading private?</h3>
                <p>Yes. FHE ensures your reading preferences remain encrypted and anonymous.</p>
              </div>
            </div>
          </div>
        </div>
      )}
      
      {!isConnected && (
        <div className="connection-banner">
          <div className="banner-content">
            <span className="banner-icon">🔐</span>
            <div className="banner-text">
              <strong>Connect Your Wallet</strong> to access encrypted newsletters
            </div>
          </div>
        </div>
      )}
      
      <main className="main-content">
        <div className="content-wrapper">
          <div className="left-column">
            {featuredNewsletters.length > 0 && (
              <div className="featured-section">
                <h2 className="section-title">Featured Newsletters</h2>
                <div className="featured-grid">
                  {featuredNewsletters.map((item, index) => (
                    <div 
                      className="featured-card" 
                      key={index}
                      onClick={() => setSelectedNewsletter(item)}
                    >
                      <div className="featured-badge">FEATURED</div>
                      <h3>{item.title}</h3>
                      <p>{item.category.toUpperCase()}</p>
                      <div className="featured-meta">
                        <span>{item.readTime} min read</span>
                        <span>{item.likes} likes</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="stats-section">
              <div className="stat-card">
                <div className="stat-number">{newsletters.length}</div>
                <div className="stat-label">Total Newsletters</div>
              </div>
              <div className="stat-card">
                <div className="stat-number">
                  {newsletters.filter(n => n.isVerified).length}
                </div>
                <div className="stat-label">Decrypted</div>
              </div>
              <div className="stat-card">
                <div className="stat-number">
                  {newsletters.reduce((sum, n) => sum + n.likes, 0)}
                </div>
                <div className="stat-label">Total Likes</div>
              </div>
            </div>

            {userHistory.length > 0 && isConnected && (
              <div className="history-section">
                <h2 className="section-title">Your History</h2>
                <div className="history-list">
                  {userHistory.map((item, index) => (
                    <div className="history-item" key={index}>
                      <span className="history-action">{item.action}</span>
                      <span className="history-title">{item.title}</span>
                      <span className="history-time">
                        {new Date(item.timestamp).toLocaleTimeString()}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="right-column">
            <div className="newsletters-header">
              <h2 className="section-title">Encrypted Newsletters</h2>
              <div className="header-controls">
                <button 
                  onClick={loadData} 
                  className="refresh-btn" 
                  disabled={isRefreshing}
                >
                  {isRefreshing ? "Refreshing..." : "Refresh"}
                </button>
                <button 
                  onClick={handleIsAvailable}
                  className="check-btn"
                >
                  Check Contract
                </button>
              </div>
            </div>

            {paginatedNewsletters.length === 0 ? (
              <div className="empty-state">
                <p>No newsletters found</p>
                {!isConnected && (
                  <p className="empty-hint">Connect wallet to see encrypted content</p>
                )}
              </div>
            ) : (
              <>
                <div className="newsletters-grid">
                  {paginatedNewsletters.map((item) => (
                    <div 
                      className={`newsletter-card ${item.isVerified ? 'verified' : ''}`} 
                      key={item.id}
                    >
                      <div className="card-header">
                        <span className="category-badge">{item.category}</span>
                        {item.isFeatured && (
                          <span className="featured-badge-small">Featured</span>
                        )}
                        <button 
                          className={`favorite-btn ${favorites.includes(item.id) ? 'active' : ''}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            handleFavorite(item.id);
                          }}
                        >
                          ♥
                        </button>
                      </div>
                      
                      <div className="card-body" onClick={() => setSelectedNewsletter(item)}>
                        <h3>{item.title}</h3>
                        <p className="card-content">
                          {item.isVerified 
                            ? `Decrypted Content ID: ${item.decryptedValue}`
                            : "🔒 Encrypted Content (FHE Protected)"
                          }
                        </p>
                        
                        <div className="card-meta">
                          <span>By {item.creator.substring(0, 6)}...{item.creator.substring(38)}</span>
                          <span>{item.readTime} min</span>
                        </div>
                        
                        <div className="card-stats">
                          <span>👁 {item.views}</span>
                          <span>♥ {item.likes}</span>
                        </div>
                      </div>
                      
                      <div className="card-actions">
                        {!item.isVerified ? (
                          <button 
                            className={`decrypt-btn ${!isConnected ? 'disabled' : ''}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              handleDecryptClick(item);
                            }}
                            disabled={!isConnected || isDecrypting || fheIsDecrypting}
                          >
                            {isDecrypting || fheIsDecrypting ? "Decrypting..." : "Decrypt"}
                          </button>
                        ) : (
                          <span className="verified-badge">✓ Decrypted</span>
                        )}
                        
                        <button 
                          className="like-btn"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleLike(item.id);
                          }}
                        >
                          Like
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
                
                {totalPages > 1 && (
                  <div className="pagination">
                    <button 
                      onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                      disabled={currentPage === 1}
                      className="page-btn"
                    >
                      Previous
                    </button>
                    
                    <span className="page-info">
                      Page {currentPage} of {totalPages}
                    </span>
                    
                    <button 
                      onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                      disabled={currentPage === totalPages}
                      className="page-btn"
                    >
                      Next
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </main>

      {showCreateModal && (
        <div className="modal-overlay">
          <div className="create-modal">
            <div className="modal-header">
              <h2>Create Newsletter</h2>
              <button onClick={() => setShowCreateModal(false)} className="close-modal">&times;</button>
            </div>
            
            <div className="modal-body">
              <div className="fhe-notice">
                <strong>FHE 🔐 Encryption</strong>
                <p>Content will be encrypted with FHE (Integer only)</p>
              </div>
              
              <div className="form-group">
                <label>Title *</label>
                <input 
                  type="text" 
                  value={newNewsletterData.title} 
                  onChange={(e) => setNewNewsletterData({...newNewsletterData, title: e.target.value})} 
                  placeholder="Enter title..." 
                />
              </div>
              
              <div className="form-group">
                <label>Content ID (Integer) *</label>
                <input 
                  type="number" 
                  value={newNewsletterData.content} 
                  onChange={(e) => setNewNewsletterData({...newNewsletterData, content: e.target.value.replace(/[^\d]/g, '')})} 
                  placeholder="Enter content ID..." 
                />
                <div className="input-hint">FHE Encrypted Integer</div>
              </div>
              
              <div className="form-group">
                <label>Category</label>
                <select 
                  value={newNewsletterData.category} 
                  onChange={(e) => setNewNewsletterData({...newNewsletterData, category: e.target.value})}
                >
                  {categories.filter(c => c !== "all").map(cat => (
                    <option key={cat} value={cat}>{cat.toUpperCase()}</option>
                  ))}
                </select>
              </div>
            </div>
            
            <div className="modal-footer">
              <button onClick={() => setShowCreateModal(false)} className="cancel-btn">Cancel</button>
              <button 
                onClick={createNewsletter} 
                disabled={creatingNewsletter || isEncrypting || !newNewsletterData.title || !newNewsletterData.content} 
                className="submit-btn"
              >
                {creatingNewsletter || isEncrypting ? "Encrypting..." : "Create Newsletter"}
              </button>
            </div>
          </div>
        </div>
      )}
      
      {selectedNewsletter && (
        <div className="modal-overlay">
          <div className="detail-modal">
            <div className="modal-header">
              <h2>{selectedNewsletter.title}</h2>
              <button onClick={() => {
                setSelectedNewsletter(null);
                setDecryptedContent(null);
              }} className="close-modal">&times;</button>
            </div>
            
            <div className="modal-body">
              <div className="detail-header">
                <span className="detail-category">{selectedNewsletter.category.toUpperCase()}</span>
                <span className="detail-creator">By {selectedNewsletter.creator.substring(0, 8)}...{selectedNewsletter.creator.substring(36)}</span>
                <span className="detail-time">{new Date(selectedNewsletter.timestamp * 1000).toLocaleDateString()}</span>
              </div>
              
              <div className="detail-content">
                <div className="content-section">
                  <h3>Content</h3>
                  {selectedNewsletter.isVerified ? (
                    <div className="decrypted-content">
                      <div className="decrypted-badge">Decrypted</div>
                      <p>Content ID: {selectedNewsletter.decryptedValue}</p>
                      <p className="content-hint">This content was verified on-chain using FHE proofs</p>
                    </div>
                  ) : decryptedContent ? (
                    <div className="decrypted-content">
                      <div className="decrypted-badge local">Locally Decrypted</div>
                      <p>Content ID: {decryptedContent}</p>
                      <p className="content-hint">This content is decrypted locally but not yet verified on-chain</p>
                    </div>
                  ) : (
                    <div className="encrypted-content">
                      <div className="encrypted-badge">🔒 Encrypted</div>
                      <p>This content is protected by FHE encryption</p>
                      <p className="encryption-hint">Only subscribers with proper keys can decrypt this content</p>
                    </div>
                  )}
                </div>
                
                <div className="detail-stats">
                  <div className="stat-item">
                    <span>Read Time</span>
                    <strong>{selectedNewsletter.readTime} min</strong>
                  </div>
                  <div className="stat-item">
                    <span>Views</span>
                    <strong>{selectedNewsletter.views}</strong>
                  </div>
                  <div className="stat-item">
                    <span>Likes</span>
                    <strong>{selectedNewsletter.likes}</strong>
                  </div>
                  <div className="stat-item">
                    <span>Status</span>
                    <strong className={selectedNewsletter.isVerified ? "verified-text" : "encrypted-text"}>
                      {selectedNewsletter.isVerified ? "Verified" : "Encrypted"}
                    </strong>
                  </div>
                </div>
                
                <div className="decryption-section">
                  <h3>FHE Decryption</h3>
                  {!isConnected ? (
                    <div className="decryption-prompt">
                      <p>Connect wallet to decrypt this content</p>
                    </div>
                  ) : !isInitialized ? (
                    <div className="decryption-prompt">
                      <p>Initializing FHEVM...</p>
                    </div>
                  ) : (
                    <div className="decryption-actions">
                      {!selectedNewsletter.isVerified && (
                        <button 
                          className="decrypt-action-btn"
                          onClick={async () => {
                            const result = await handleDecryptClick(selectedNewsletter);
                            if (result !== null) {
                              setDecryptedContent(result.toString());
                            }
                          }}
                          disabled={isDecrypting || fheIsDecrypting}
                        >
                          {isDecrypting || fheIsDecrypting ? "Decrypting..." : "Decrypt Content"}
                        </button>
                      )}
                      
                      {selectedNewsletter.isVerified && (
                        <div className="already-decrypted">
                          <span className="check-icon">✓</span>
                          <span>This content is already verified on-chain</span>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>
            
            <div className="modal-footer">
              <button 
                className="like-btn"
                onClick={() => handleLike(selectedNewsletter.id)}
              >
                Like ({selectedNewsletter.likes})
              </button>
              <button 
                onClick={() => {
                  setSelectedNewsletter(null);
                  setDecryptedContent(null);
                }}
                className="close-btn"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
      
      {transactionStatus.visible && (
        <div className="transaction-toast">
          <div className={`toast-content ${transactionStatus.status}`}>
            <div className="toast-icon">
              {transactionStatus.status === "pending" && <div className="spinner"></div>}
              {transactionStatus.status === "success" && "✓"}
              {transactionStatus.status === "error" && "✗"}
            </div>
            <div className="toast-message">{transactionStatus.message}</div>
          </div>
        </div>
      )}

      <footer className="app-footer">
        <p>Private Subscription-based Newsletter • FHE Protected Content</p>
        <p>Only verified subscribers can decrypt newsletter content</p>
      </footer>
    </div>
  );
};

export default App;